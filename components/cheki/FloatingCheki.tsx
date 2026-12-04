"use client";

import { useReducedMotion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import {
  INITIAL_ROAM,
  ROAM_ENTER_EASING,
  ROAM_OFFSET_PX,
  ROAM_TIMING,
  advance,
  appear,
  interrupt,
  type RoamState,
} from "@/lib/cheki/roam";
import { avoidOffset, type Rect } from "@/lib/cheki/avoid";
import { classifyMove, type ChekiMove } from "@/lib/cheki/move";
import { useChekiStore } from "@/stores/cheki-store";
import { ConnectedCheki } from "./Cheki";

/** 체키가 붙는 모서리 여백(px) — Layer 안에서 right/left 12px */
const CORNER_PX = 12;
/** 캔버스 무대 크기(lib/cheki/engine.ts 의 STAGE_W·STAGE_H). scale 을 곱해 실제 px 이 된다. */
const STAGE_W = 32;
const STAGE_H = 44;
/** 피해야 할 화면 요소 — 매 프레임 읽지 않고, 측정 시점에 한 번만 읽는다. */
const AVOID_SELECTOR = 'button, a, h1, h2, h3, p, [data-cheki-avoid]';

/**
 * 지금 화면에 실제로 보이는 텍스트·버튼 사각형만 모은다.
 *
 * - 체키 자신(레이어)은 제외한다.
 * - 투명·숨김·화면 밖 요소는 제외한다.
 * - 다른 화면에 가려진 요소는 `elementFromPoint` 로 걸러낸다
 *   (예: 음성 코치가 위에 떠 있을 때 뒤의 요약 화면 글자).
 */
function collectObstacles(layer: HTMLElement | null): Rect[] {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const rects: Rect[] = [];
  const nodes = document.querySelectorAll<HTMLElement>(AVOID_SELECTOR);
  for (const el of nodes) {
    if (layer && layer.contains(el)) continue;
    if (el.closest('[aria-hidden="true"], [data-cheki-ignore]')) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) continue;
    if (rect.bottom <= 0 || rect.top >= vh || rect.right <= 0 || rect.left >= vw) continue;
    const style = window.getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none") continue;
    if (Number(style.opacity) === 0) continue;
    const cx = Math.min(vw - 1, Math.max(0, (Math.max(rect.left, 0) + Math.min(rect.right, vw)) / 2));
    const cy = Math.min(vh - 1, Math.max(0, (Math.max(rect.top, 0) + Math.min(rect.bottom, vh)) / 2));
    // 화면에 일부만 걸친 요소(가로 스크롤 카드 등)는 가려짐 판정을 건너뛰고 일단 피한다.
    const fullyVisible = rect.left >= 0 && rect.top >= 0 && rect.right <= vw && rect.bottom <= vh;
    if (fullyVisible) {
      const hit = document.elementFromPoint(cx, cy);
      if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) continue;
    }
    rects.push({ left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom });
  }
  return rects;
}

/**
 * 모서리 배회 + 충돌 회피 플로팅 체키 (Edge-Peek Roaming)
 *
 * 회원 화면 아래쪽 모서리에 붙어 우하단 → 좌하단을 한두 번 오가며 장면을 튼다.
 * - `fixed` + `pointer-events-none`: 버튼 탭을 절대 가로채지 않는다.
 * - 움직임은 `transform: translate3d(...)` 와 `opacity` 뿐이다 (layout 속성 애니메이션 없음).
 * - 숨김 이동 1.5초 동안은 `visibility: hidden` + 재생 루프 정지로 CPU·램을 쓰지 않는다.
 * - '동작 줄이기'가 켜져 있으면 배회하지 않고 우하단 정지 컷으로만 보여준다.
 * - 전역 스토어의 playId 가 오르면(앱 이벤트) 숨김/퇴장 중이어도 그 자리에서 다시 나타난다.
 * - 모서리 자리가 텍스트·버튼과 겹치면 가장 가까운 빈 여백으로 쓱 비켜난다
 *   (측정은 마운트·리사이즈·스크롤 종료 150ms·화면 전환 때만).
 *
 * 음성 코치(z-50) 위, 바텀시트(z-60) 아래인 z-[55] 에 둔다.
 */
export function FloatingCheki({
  scale = 2,
  /** 화면 아래 여백(px). 하단 액션 바(h-16) 위에 뜬다 */
  bottom = 96,
  /** 화면 구성이 바뀔 때(코치 열림·단계 전환) 한 번 다시 재라고 알려주는 값 */
  layoutKey,
  /** 운동 중처럼 계속 보여야 할 때: 머문 뒤 사라지지 않고 그 자리를 지킨다 */
  keepVisible = false,
  /** 바텀시트·모달처럼 체키보다 위에 떠야 하는 화면이 열렸을 때 잠시 숨긴다 */
  hidden = false,
  /**
   * 회피로 자리를 크게 옮길 때(올라감·내려감·옆으로) 한 번 알린다 — 나중에 '이동 중 표정'을 붙일 자리.
   * 지금은 아무도 듣지 않아도 된다. 붙일 때는 `triggers.ts` 의 `sceneForMove()` 로 장면을 골라
   * `useChekiStore.getState().play(scene)` 로 튼다 (docs/CHEKI_CHARACTER_SPEC.md 5-1).
   */
  onRelocate,
}: {
  scale?: number;
  bottom?: number;
  layoutKey?: string | number;
  keepVisible?: boolean;
  hidden?: boolean;
  onRelocate?: (move: ChekiMove) => void;
}) {
  const reduced = useReducedMotion() === true;
  const [roam, setRoam] = useState<RoamState>(INITIAL_ROAM);
  const [avoid, setAvoid] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const layerRef = useRef<HTMLDivElement | null>(null);

  /** 지금 서 있으려는 자리를 기준으로 가장 가까운 빈 여백을 찾는다. */
  const measure = useCallback(() => {
    if (typeof window === "undefined") return;
    const bounds = { width: window.innerWidth, height: window.innerHeight };
    const stageW = STAGE_W * scale;
    const stageH = STAGE_H * scale;
    const containerWidth = Math.min(bounds.width, 448); // max-w-md
    const containerLeft = (bounds.width - containerWidth) / 2;
    const left =
      roam.side === "right" ? containerLeft + containerWidth - CORNER_PX - stageW : containerLeft + CORNER_PX;
    const top = bounds.height - bottom - stageH;
    const anchor: Rect = { left, top, right: left + stageW, bottom: top + stageH };
    const offset = avoidOffset(anchor, collectObstacles(layerRef.current), bounds);
    setAvoid((current) => (current.x === offset.x && current.y === offset.y ? current : { x: offset.x, y: offset.y }));
  }, [bottom, roam.side, scale]);

  const measureRef = useRef(measure);
  useEffect(() => {
    measureRef.current = measure;
  }, [measure]);

  // 회피로 자리를 옮길 때 알린다 — 화면이 다시 잰 자리와 달라졌을 때만(8px 이상) 한 번.
  // 콜백은 ref 로 받아, 부모가 매 렌더마다 새 함수를 넘겨도 다시 재지 않는다.
  const relocateRef = useRef(onRelocate);
  useEffect(() => {
    relocateRef.current = onRelocate;
  }, [onRelocate]);
  const lastAvoid = useRef(avoid);
  useEffect(() => {
    const move = classifyMove(lastAvoid.current, avoid);
    lastAvoid.current = avoid;
    if (move) relocateRef.current?.(move);
  }, [avoid]);

  // 첫 등장 — 첫 페인트(화면 밖) 뒤에 우하단으로 뿅
  useEffect(() => {
    if (reduced) return;
    const id = window.requestAnimationFrame(() => setRoam((state) => appear(state) ?? state));
    return () => window.cancelAnimationFrame(id);
  }, [reduced]);

  // 단계별 시간 — 끝나면 다음 상태로 (정착이면 그대로)
  useEffect(() => {
    if (reduced) return;
    // 코치 진행 중에는 머문 자리에서 계속 보인다 (휙 사라졌다 나타나면 호루라기가 끊긴 것처럼 보인다)
    if (keepVisible && roam.phase === "rest") return;
    const delay =
      roam.phase === "enter"
        ? ROAM_TIMING.enterMs
        : roam.phase === "rest"
          ? ROAM_TIMING.restMs
          : roam.phase === "exit"
            ? ROAM_TIMING.exitMs
            : roam.visits === 0
              ? null
              : ROAM_TIMING.hiddenMs;
    if (delay === null) return;
    const id = window.setTimeout(() => setRoam((state) => advance(state) ?? state), delay);
    return () => window.clearTimeout(id);
  }, [reduced, roam.phase, roam.side, roam.visits, keepVisible]);

  // 앱 이벤트 우선 인터럽트 — 숨김/퇴장 중이었으면 지금 코너에서 바로 나타난다.
  // 화면(코치 등)이 함께 바뀌는 이벤트라, 레이아웃이 자리 잡은 뒤 한 번만 다시 잰다.
  const seenPlayId = useRef<number>(0);
  useEffect(() => {
    seenPlayId.current = useChekiStore.getState().playId;
    return useChekiStore.subscribe((state) => {
      if (state.playId === seenPlayId.current) return;
      seenPlayId.current = state.playId;
      if (!reduced) setRoam((current) => interrupt(current) ?? current);
      window.setTimeout(() => measureRef.current(), 260);
    });
  }, [reduced]);

  // 마운트 · 코너 변경 · 화면 전환(layoutKey) 시 측정 — 전환 애니메이션이 끝난 뒤 한 번 더.
  useEffect(() => {
    const frame = window.requestAnimationFrame(() => measure());
    const timer = window.setTimeout(() => measure(), 240);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [measure, layoutKey]);

  // 리사이즈·회전
  useEffect(() => {
    let frame = 0;
    const onResize = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => measure());
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
    };
  }, [measure]);

  // 스크롤 종료(150ms 디바운스) 뒤 한 번 — 스크롤 중에는 DOM 을 읽지 않는다.
  useEffect(() => {
    let timer: number | undefined;
    const onScroll = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      timer = window.setTimeout(() => measure(), 150);
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      if (timer !== undefined) window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [measure]);

  const translate = `translate3d(${avoid.x}px, ${avoid.y}px, 0)`;

  if (reduced) {
    return (
      <Layer bottom={bottom} layerRef={layerRef}>
        <div
          style={{
            position: "absolute",
            right: CORNER_PX,
            bottom: 0,
            pointerEvents: "none",
            transform: translate,
            visibility: hidden ? "hidden" : "visible",
          }}
        >
          <ConnectedCheki scale={scale} paused={hidden} />
        </div>
      </Layer>
    );
  }

  const away = roam.phase === "hidden" || roam.phase === "exit";
  const offset = roam.side === "right" ? ROAM_OFFSET_PX : -ROAM_OFFSET_PX;

  const style: CSSProperties = {
    position: "absolute",
    bottom: 0,
    right: roam.side === "right" ? CORNER_PX : "auto",
    left: roam.side === "left" ? CORNER_PX : "auto",
    visibility: hidden || roam.phase === "hidden" ? "hidden" : "visible",
    opacity: hidden || away ? 0 : 1,
    transform: `translate3d(${(away ? offset : 0) + avoid.x}px, ${avoid.y}px, 0)`,
    transition:
      hidden || roam.phase === "hidden"
        ? "opacity 200ms ease-out" // 시트가 열릴 때는 애니메이션 없이 순간 숨김
        : roam.phase === "exit"
          ? `transform ${ROAM_TIMING.exitMs}ms ease-in, opacity ${ROAM_TIMING.exitMs}ms ease-in`
          : roam.phase === "enter"
            ? `transform ${ROAM_TIMING.enterMs}ms ${ROAM_ENTER_EASING}, opacity ${Math.round(ROAM_TIMING.enterMs / 2)}ms ease-out`
            : "transform 350ms ease-out",
    willChange: hidden || roam.phase === "hidden" ? undefined : "transform, opacity",
  };

  return (
    <Layer bottom={bottom} layerRef={layerRef}>
      <div style={style} aria-hidden={hidden || roam.phase === "hidden"}>
        {/* 숨김 상태에서는 7fps 루프를 멈춰 전력·램을 쓰지 않는다 */}
        <ConnectedCheki scale={scale} paused={hidden || roam.phase === "hidden"} />
      </div>
    </Layer>
  );
}

/** 화면을 덮지 않으면서 모서리에만 붙는 컨테이너 (모바일 폭 기준으로 정렬, 높이 0) */
function Layer({
  bottom,
  layerRef,
  children,
}: {
  bottom: number;
  layerRef: RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  return (
    <div
      ref={layerRef}
      className="pointer-events-none fixed inset-x-0 z-[55] mx-auto w-full max-w-md"
      style={{ bottom, height: 0 }}
    >
      {children}
    </div>
  );
}
