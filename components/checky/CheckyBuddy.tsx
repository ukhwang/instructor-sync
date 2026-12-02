"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { animate, motion, useMotionValue, useReducedMotion, type AnimationPlaybackControls } from "motion/react";

import { Checky } from "@/components/checky/Checky";
import {
  HOLD_SELECTOR,
  LOADING_SELECTOR,
  anyVisible,
  collectObstacles,
  readLayout,
} from "@/components/checky/checky-dom";
import { checkyBus } from "@/lib/checky/bus";
import { COACH_SCENE, sceneForPath, type CheckyScene } from "@/lib/checky/scenes";
import {
  arriveMachine,
  createMachine,
  pickOne,
  remainingDwell,
  requestState,
  tickMachine,
  type CheckyMachine,
  type CheckyRequestKind,
  type CheckyState,
} from "@/lib/checky/states";
import {
  buildZones,
  chooseZone,
  facingFor,
  isZoneClear,
  pathTimes,
  planPath,
  walkSeconds,
  type LayoutSnapshot,
  type Zone,
} from "@/lib/checky/zones";

/**
 * 체키 배회 레이어(position: fixed 한 장). 이동은 transform: translate3d 만 쓴다.
 * - 평소 pointer-events: none, 멈춰 있을 때 몸통만 탭 가능(째려보며 한마디).
 * - 버튼·입력·시트·토스트·모달·data-checky-avoid 와 겹치면 그 자리를 버리고 다른 구역으로 간다.
 * - z-index 25: 하단 탭바(40)·시트/모달(50~60)·토스트보다 아래.
 * - aria-hidden, 포커스 받지 않음, safe-area-inset 준수.
 */

const LAYER_Z = 25;
const LINE_MS = 2600;
const SIGNAL_DEBOUNCE_MS = 280;
const SCROLL_DEBOUNCE_MS = 180;
const RESIZE_DEBOUNCE_MS = 160;

interface BuddyView {
  state: CheckyState;
  facing: 1 | -1;
  visible: boolean;
  held: boolean;
  walking: boolean;
  line: string | null;
  lineOnRight: boolean;
  size: number;
}

function sizeForWidth(width: number): number {
  return width < 640 ? 48 : 56;
}

const translate3d = ({ x, y }: { x?: unknown; y?: unknown }) =>
  `translate3d(${String(x ?? "0px")}, ${String(y ?? "0px")}, 0)`;

export default function CheckyBuddy() {
  const pathname = usePathname();
  const [forced, setForced] = useState(false);

  useEffect(
    () =>
      checkyBus.subscribe((message) => {
        if (message.type === "layer") setForced(message.on);
      }),
    [],
  );

  const routeScene = sceneForPath(pathname);
  const scene = routeScene.mode === "off" && forced ? COACH_SCENE : routeScene;
  if (scene.mode === "off") return null;
  return <BuddyRunner scene={scene} pathname={pathname ?? ""} key={scene.mode} />;
}

function BuddyRunner({ scene, pathname }: { scene: CheckyScene; pathname: string }) {
  const reduced = useReducedMotion() ?? false;
  const x = useMotionValue(-240);
  const y = useMotionValue(-240);
  const layerRef = useRef<HTMLDivElement>(null);
  const probeRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<BuddyView>({
    state: scene.mode === "quiet" ? "peek" : "idle",
    facing: -1,
    visible: false,
    held: false,
    walking: false,
    line: null,
    lineOnRight: true,
    size: 48,
  });

  // 런타임(타이머·현재 구역·상태 머신)은 렌더와 무관하게 ref 하나에 모아 둔다.
  const apiRef = useRef<{ onRoute: () => void; onTap: () => void } | null>(null);

  useEffect(() => {
    const rand = Math.random;
    const now = () => performance.now();
    let disposed = false;

    let machine: CheckyMachine = createMachine(scene.mode === "quiet" ? "peek" : "idle", now(), rand);
    let zone: Zone | null = null;
    let layout: LayoutSnapshot | null = null;
    let size = 48;
    let facing: 1 | -1 = -1;
    let visible = false;
    let held = false;
    let pageHidden = document.hidden;
    let thinking = false;
    let busThinking = false;
    let walk: AnimationPlaybackControls[] = [];
    let walking = false;
    let lastArrival: CheckyState | undefined;
    let lastLine: string | undefined;
    let line: string | null = null;
    let lastInput = now();

    const timers = new Map<string, number>();
    const setTimer = (name: string, ms: number, fn: () => void) => {
      const old = timers.get(name);
      if (old !== undefined) window.clearTimeout(old);
      timers.set(
        name,
        window.setTimeout(() => {
          timers.delete(name);
          if (!disposed) fn();
        }, ms),
      );
    };
    const clearTimer = (name: string) => {
      const old = timers.get(name);
      if (old !== undefined) window.clearTimeout(old);
      timers.delete(name);
    };

    const render = () => {
      if (disposed) return;
      const lineOnRight = x.get() + size / 2 > (layout?.width ?? window.innerWidth) / 2;
      setView({ state: machine.state, facing, visible, held, walking, line, lineOnRight, size });
    };

    const commit = (next: CheckyMachine) => {
      machine = next;
      if (machine.pending !== null) {
        const wait = remainingDwell(machine, now());
        if (Number.isFinite(wait)) setTimer("dwell", wait + 20, () => commit(tickMachine(machine, now(), rand)));
      }
      render();
    };

    const request = (state: CheckyState, kind: CheckyRequestKind = "ambient") => {
      // 걷는 중에는 도착할 때 적용(pending)하도록 미룬다.
      const effectiveKind = walking && state !== "walk" ? "ambient" : kind;
      commit(requestState(machine, state, now(), rand, effectiveKind));
    };

    const measure = () => {
      layout = readLayout(probeRef.current, layerRef.current);
      size = sizeForWidth(layout.width);
      return layout;
    };

    const zonesNow = () => buildZones(measure(), size, scene.zones);
    const obstacles = () => collectObstacles(layerRef.current);

    let walkTarget: Zone | null = null;
    /** 걷기를 멈춘다. 걷던 중이면 목적지에 바로 내려놓고 가만히(탭 숨김·모달 등 보이지 않는 순간에만 쓰임). */
    const stopWalk = (snap = true) => {
      walk.forEach((controls) => controls.stop());
      walk = [];
      if (!walking) return;
      walking = false;
      if (!snap) {
        walkTarget = null;
        return;
      }
      if (walkTarget) {
        jumpTo(walkTarget);
        zone = walkTarget;
        facing = walkTarget.facing;
      }
      walkTarget = null;
      commit(arriveMachine(machine, "idle", now(), rand));
    };

    const setVisible = (next: boolean) => {
      if (visible === next) return;
      visible = next;
      render();
    };

    const arriveAt = (target: Zone, arrival: CheckyState) => {
      walking = false;
      zone = target;
      facing = target.facing;
      lastArrival = arrival;
      commit(arriveMachine(machine, arrival, now(), rand));
      scheduleMove();
    };

    const jumpTo = (target: Zone) => {
      x.set(target.x);
      y.set(target.y);
    };

    const moveTo = (target: Zone, arrival: CheckyState) => {
      stopWalk(false);
      const from = { x: x.get(), y: y.get() };
      const to = { x: target.x, y: target.y };
      if (!visible || reduced) {
        // 숨어 있다 다시 나오기·동작 줄이기: 걷지 않고 0.2초 페이드로 자리만 바꾼다.
        const wasVisible = visible;
        setVisible(false);
        setTimer("fade", wasVisible ? 200 : 0, () => {
          jumpTo(target);
          setVisible(true);
          arriveAt(target, arrival);
        });
        return;
      }
      const points = planPath(from, to, layout ?? measure(), size);
      const seconds = walkSeconds(points);
      const times = pathTimes(points);
      facing = facingFor(from, to, facing);
      walking = true;
      walkTarget = target;
      commit(requestState(machine, "walk", now(), rand, "urgent"));
      const ease = "linear" as const;
      const xs = animate(x, points.map((p) => p.x), { duration: seconds, times, ease });
      const ys = animate(y, points.map((p) => p.y), { duration: seconds, times, ease });
      walk = [xs, ys];
      xs.then(() => {
        if (disposed || walk[0] !== xs) return;
        walk = [];
        walkTarget = null;
        arriveAt(target, arrival);
      });
    };

    const scheduleMove = () => {
      const [min, max] = scene.moveEveryMs;
      const wait = Math.max(min + rand() * (max - min), remainingDwell(machine, now()) || 0);
      setTimer("move", Number.isFinite(wait) ? wait : max, () => {
        if (held || pageHidden || walking) return scheduleMove();
        const target = chooseZone(zonesNow(), size, obstacles(), rand, zone?.id);
        if (!target) return scheduleMove();
        moveTo(target, pickOne(scene.arrival, rand, lastArrival));
      });
    };

    /** 지금 자리가 여전히 안전한지 확인하고, 아니면 다른 구역으로(없으면 숨김). */
    const validate = (snap: boolean) => {
      if (walking || pageHidden) return;
      const zones = zonesNow();
      const blocked = obstacles();
      const same = zone ? zones.find((candidate) => candidate.id === zone?.id) : undefined;
      if (same && isZoneClear(same, size, blocked)) {
        if (snap && (Math.abs(same.x - x.get()) > 1 || Math.abs(same.y - y.get()) > 1)) jumpTo(same);
        zone = same;
        setVisible(true);
        return;
      }
      if (held) {
        // 운동 진행 중·모달: 움직이지 않는다. 가리는 자리면 숨기기만 한다.
        setVisible(false);
        return;
      }
      const target = chooseZone(zones, size, blocked, rand, zone?.id);
      if (!target) {
        setVisible(false);
        return;
      }
      if (snap || !visible) {
        jumpTo(target);
        zone = target;
        facing = target.facing;
        setVisible(true);
        render();
        return;
      }
      moveTo(target, "idle");
    };

    const checkSignals = () => {
      const nextHeld = anyVisible(HOLD_SELECTOR, layerRef.current);
      if (nextHeld !== held) {
        held = nextHeld;
        if (held) stopWalk();
        render();
      }
      if (scene.thinkOnLoading) {
        const loading = anyVisible(LOADING_SELECTOR, layerRef.current) || busThinking;
        if (loading && !thinking) {
          thinking = true;
          request("think");
        } else if (!loading && thinking) {
          thinking = false;
          if (machine.state === "think" || machine.pending === "think") request("idle");
        }
      }
      validate(false);
    };

    const armNudge = () => {
      if (scene.nudgeAfterMs === null) return;
      const due = lastInput + scene.nudgeAfterMs - now();
      setTimer("nudge", Math.max(250, due), () => {
        if (scene.nudgeAfterMs === null) return;
        if (now() - lastInput >= scene.nudgeAfterMs && !held && !pageHidden && visible) {
          request("nudge");
          lastInput = now();
        }
        armNudge();
      });
    };

    const say = () => {
      if (scene.lines.length === 0) return;
      line = pickOne(scene.lines, rand, lastLine);
      lastLine = line;
      render();
      setTimer("line", LINE_MS, () => {
        line = null;
        render();
      });
    };

    // ── 첫 배치 ───────────────────────────────────────────
    const place = () => {
      const zones = zonesNow();
      const target = chooseZone(zones, size, obstacles(), rand, null, "corner-right");
      if (!target) {
        render();
        setTimer("retry", 1500, place);
        return;
      }
      jumpTo(target);
      zone = target;
      facing = target.facing;
      visible = true;
      render();
      scheduleMove();
    };

    // ── 이벤트 ───────────────────────────────────────────
    const onInput = () => {
      lastInput = now();
    };
    const onVisibility = () => {
      pageHidden = document.hidden;
      if (pageHidden) {
        stopWalk();
        clearTimer("move");
        return;
      }
      if (scene.stretchOnReturn) request("stretch");
      validate(true);
      scheduleMove();
      armNudge();
    };
    const onScroll = () => setTimer("scroll", SCROLL_DEBOUNCE_MS, () => validate(false));
    const onResize = () => setTimer("resize", RESIZE_DEBOUNCE_MS, () => validate(true));

    const observer = new MutationObserver(() => {
      if (!timers.has("signals")) setTimer("signals", SIGNAL_DEBOUNCE_MS, checkSignals);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["aria-busy", "aria-modal", "role", "data-checky-still", "data-checky-avoid", "class", "open"],
    });

    const unsubscribe = checkyBus.subscribe((message) => {
      if (message.type === "cheer") {
        request("cheer", "urgent");
        setTimer("cheer-check", 50, () => validate(false));
      } else if (message.type === "think") {
        busThinking = message.on;
        checkSignals();
      } else if (message.type === "hold") {
        held = message.on || anyVisible(HOLD_SELECTOR, layerRef.current);
        if (held) stopWalk();
        render();
      }
    });

    window.addEventListener("pointerdown", onInput, { capture: true, passive: true });
    window.addEventListener("keydown", onInput, { capture: true });
    window.addEventListener("wheel", onInput, { passive: true });
    window.addEventListener("touchstart", onInput, { passive: true });
    window.addEventListener("scroll", onInput, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);

    apiRef.current = {
      onRoute: () => {
        if (disposed) return;
        stopWalk(false);
        if (machine.state === "walk") commit(arriveMachine(machine, "idle", now(), rand));
        lastInput = now();
        // 새 화면이 그려진 뒤에 재야 자리가 맞는다.
        setTimer("route", 120, () => {
          held = anyVisible(HOLD_SELECTOR, layerRef.current);
          const target = chooseZone(zonesNow(), size, obstacles(), rand, null, zone?.kind ?? "corner-right");
          if (!target) {
            setVisible(false);
            scheduleMove();
            return;
          }
          if (held) {
            jumpTo(target);
            zone = target;
            facing = target.facing;
            setVisible(true);
            render();
            return;
          }
          moveTo(target, scene.mode === "quiet" ? "peek" : "idle");
        });
      },
      onTap: () => {
        if (walking || held) return;
        request("nudge", "urgent");
        say();
      },
    };

    held = anyVisible(HOLD_SELECTOR, layerRef.current);
    place();
    armNudge();
    checkSignals();

    return () => {
      disposed = true;
      apiRef.current = null;
      walk.forEach((controls) => controls.stop());
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
      observer.disconnect();
      unsubscribe();
      window.removeEventListener("pointerdown", onInput, { capture: true });
      window.removeEventListener("keydown", onInput, { capture: true });
      window.removeEventListener("wheel", onInput);
      window.removeEventListener("touchstart", onInput);
      window.removeEventListener("scroll", onInput);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [scene, reduced, x, y]);

  // 라우트 이동 → 새 자리로 걸어가서 가만히(첫 렌더는 place 가 처리).
  const firstRoute = useRef(true);
  useEffect(() => {
    if (firstRoute.current) {
      firstRoute.current = false;
      return;
    }
    apiRef.current?.onRoute();
  }, [pathname]);

  const { size } = view;
  return (
    <>
      <div
        ref={probeRef}
        aria-hidden="true"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          width: 0,
          height: 0,
          paddingTop: "env(safe-area-inset-top)",
          paddingBottom: "env(safe-area-inset-bottom)",
          paddingLeft: "env(safe-area-inset-left)",
          paddingRight: "env(safe-area-inset-right)",
          visibility: "hidden",
          pointerEvents: "none",
        }}
      />
      <motion.div
        ref={layerRef}
        aria-hidden="true"
        data-checky-layer=""
        data-checky-scene={scene.mode}
        style={{
          position: "fixed",
          left: 0,
          top: 0,
          width: size,
          height: size,
          zIndex: LAYER_Z,
          pointerEvents: "none",
          x,
          y,
          willChange: "transform",
        }}
        transformTemplate={translate3d}
        initial={{ opacity: 0 }}
        animate={{ opacity: view.visible ? 1 : 0 }}
        transition={{ duration: 0.2 }}
      >
        {view.line ? (
          <div
            className="pointer-events-none absolute bottom-full mb-1 w-max max-w-[180px] rounded-xl border border-ink bg-white px-2.5 py-1.5 text-xs font-bold leading-snug text-ink"
            style={view.lineOnRight ? { right: 0 } : { left: 0 }}
          >
            {view.line}
          </div>
        ) : null}
        <Checky
          state={view.state}
          size={size}
          facing={view.facing}
          paused={view.held || !view.visible}
          interactive={view.visible && !view.walking && !view.held}
          onBodyPointerDown={() => apiRef.current?.onTap()}
        />
      </motion.div>
    </>
  );
}
