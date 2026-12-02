"use client";

import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { animate, motion, useInView, useReducedMotion, type Transition } from "motion/react";

import {
  LEDGE_Y,
  LOOPS,
  LOOP_NEUTRAL,
  PIVOTS,
  POSES,
  armPath,
  canBlink,
  type LoopPart,
  type LoopTrack,
} from "@/lib/checky/poses";
import { detailForSize, resolveMotionPolicy, strokeForSize } from "@/lib/checky/motion-policy";
import { CHECKY_STATES, type CheckyState } from "@/lib/checky/states";
import { usePageVisible } from "@/lib/checky/use-page-visible";

/**
 * 체키(연필 버디) — 파츠를 나눈 인라인 SVG + motion/react 애니메이션.
 * 색은 잉크 #111827 · 코발트 #2563EB 두 가지(몸통 바탕은 종이 흰색)만 쓴다. 그라데이션·그림자·질감 없음.
 * 움직임은 transform/opacity(팔·입은 같은 구조 path morph)만 쓴다.
 *
 * <Checky state="idle" size={64} />
 */

const INK = "#111827";
const COBALT = "#2563EB";
const PAPER = "#FFFFFF";

const POSE_SPRING: Transition = { type: "spring", stiffness: 260, damping: 24, mass: 0.8 };
const MORPH: Transition = { duration: 0.42, ease: [0.16, 1, 0.3, 1] };
const INSTANT: Transition = { duration: 0 };
const SETTLE: Transition = { duration: 0.24, ease: "easeOut" };
/** 상태가 바뀌면 반복 동작을 잠깐 중립으로 되돌린 뒤 새 반복을 시작한다(튀지 않게). */
const LOOP_HANDOFF_MS = 260;

type PivotName = keyof typeof PIVOTS;

function pivot(name: PivotName) {
  const [x, y] = PIVOTS[name];
  return { originX: `${x}px`, originY: `${y}px`, transformBox: "view-box" as const };
}

interface LoopSpec {
  readonly target: Record<string, number[]>;
  readonly transition: Transition;
}

function toLoopSpec(track: LoopTrack): LoopSpec {
  const target: Record<string, number[]> = {};
  for (const [key, values] of Object.entries(track.values)) target[key] = [...values];
  return {
    target,
    transition: {
      duration: track.duration,
      repeat: track.repeat,
      repeatDelay: track.repeatDelay,
      times: track.times ? [...track.times] : undefined,
      ease: track.ease ?? "easeInOut",
      delay: track.delay,
    },
  };
}

// 객체 정체성을 고정해 두어 리렌더 때 애니메이션이 다시 시작되지 않게 한다.
const LOOP_SPECS = Object.fromEntries(
  CHECKY_STATES.map((state) => [
    state,
    Object.fromEntries(Object.entries(LOOPS[state]).map(([part, track]) => [part, toLoopSpec(track)])),
  ]),
) as Record<CheckyState, Partial<Record<LoopPart, LoopSpec>>>;

const ARM_PATHS = Object.fromEntries(
  CHECKY_STATES.map((state) => [state, { L: armPath(POSES[state].armL), R: armPath(POSES[state].armR) }]),
) as Record<CheckyState, { L: string; R: string }>;

export interface CheckyProps {
  state?: CheckyState;
  /** 화면에 그려질 크기(px). 24~120 권장 */
  size?: number;
  /** 1 = 오른쪽을 봄, -1 = 왼쪽을 봄 */
  facing?: 1 | -1;
  /** true 면 반복 동작·깜빡임을 멈추고 현재 포즈로 고정 */
  paused?: boolean;
  className?: string;
  /** 넣으면 role="img" 로 읽힌다. 없으면 장식으로 숨긴다. */
  label?: string;
  /** 몸통 탭을 받을지(배회 레이어에서만 true) */
  interactive?: boolean;
  onBodyPointerDown?: (event: ReactPointerEvent<SVGRectElement>) => void;
}

export function Checky({
  state = "idle",
  size = 64,
  facing = 1,
  paused = false,
  className,
  label,
  interactive = false,
  onBodyPointerDown,
}: CheckyProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const blinkRef = useRef<SVGGElement>(null);
  const inView = useInView(svgRef, { amount: 0.1 });
  const pageVisible = usePageVisible();
  const reduced = useReducedMotion() ?? false;
  const policy = resolveMotionPolicy({ reducedMotion: reduced, pageHidden: !pageVisible, inView, held: paused });

  const [loopState, setLoopState] = useState<CheckyState>(state);
  useEffect(() => {
    if (loopState === state) return;
    const timer = window.setTimeout(() => setLoopState(state), LOOP_HANDOFF_MS);
    return () => window.clearTimeout(timer);
  }, [loopState, state]);

  // 3~6초마다 무작위 깜빡임. 반복 타이머 하나만, 멈춤·화면 밖·숨김이면 돌리지 않는다.
  const blinkOn = policy.blink && canBlink(state);
  useEffect(() => {
    if (!blinkOn) return;
    let timer = 0;
    const schedule = () => {
      timer = window.setTimeout(() => {
        const el = blinkRef.current;
        if (el) animate(el, { scaleY: [1, 0.1, 1] }, { duration: 0.18, ease: "easeInOut" });
        schedule();
      }, 3000 + Math.random() * 3000);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [blinkOn]);

  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const partId = (part: string) => `checky-${uid}-${part}`;
  const clipId = partId("clip");

  const pose = POSES[state];
  const sw = strokeForSize(size);
  const small = detailForSize(size) === "small";
  const poseT = policy.poseTransition === "spring" ? POSE_SPRING : INSTANT;
  const morphT = policy.poseTransition === "spring" ? MORPH : INSTANT;
  const loopsLive = policy.loops && loopState === state;

  const loop = (part: LoopPart) => {
    const spec = loopsLive ? LOOP_SPECS[state][part] : undefined;
    if (spec) return { animate: spec.target, transition: spec.transition };
    return { animate: LOOP_NEUTRAL[part], transition: policy.loops ? SETTLE : INSTANT };
  };

  const line = {
    fill: "none",
    stroke: INK,
    strokeWidth: sw,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  const dotsOn = pose.dots > 0;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      overflow="visible"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      data-checky-state={state}
    >
      <defs>
        <clipPath id={clipId}>
          <motion.rect
            x={-24}
            y={-80}
            width={112}
            height={80 + LEDGE_Y}
            initial={false}
            animate={{ y: pose.ledge === 0 ? 0 : 40 }}
            transition={poseT}
          />
        </clipPath>
      </defs>

      <motion.g
        key={reduced ? state : "live"}
        initial={reduced ? { opacity: 0 } : false}
        animate={{ opacity: 1 }}
        transition={{ duration: policy.fadeSeconds }}
      >
        <motion.g
          style={pivot("figure")}
          initial={false}
          animate={{ scaleX: facing }}
          transition={policy.poseTransition === "spring" ? { duration: 0.2 } : INSTANT}
        >
          <g clipPath={`url(#${clipId})`}>
            <motion.g style={pivot("figure")} initial={false} animate={pose.figure} transition={poseT}>
              <motion.g style={pivot("figure")} initial={false} {...loop("figure")}>
                <g id={partId("legs")} data-part="legs">
                  <motion.g style={pivot("legL")} initial={false} animate={{ rotate: pose.legL }} transition={poseT}>
                    <motion.path d="M27 47.5 L26 59 L22.5 59" style={pivot("legL")} initial={false} {...loop("legL")} {...line} />
                  </motion.g>
                  <motion.g style={pivot("legR")} initial={false} animate={{ rotate: pose.legR }} transition={poseT}>
                    <motion.path d="M37 47.5 L38 59 L41.5 59" style={pivot("legR")} initial={false} {...loop("legR")} {...line} />
                  </motion.g>
                </g>

                <motion.g style={pivot("upper")} initial={false} animate={pose.upper} transition={poseT}>
                  <motion.g style={pivot("upper")} initial={false} {...loop("upper")}>
                    <g id={partId("tip")} data-part="tip">
                      <path d="M22 42 L42 42 L32 55 Z" fill={PAPER} stroke={INK} strokeWidth={sw} strokeLinejoin="round" />
                      <path d={small ? "M27.8 49.6 L36.2 49.6 L32 55 Z" : "M28.9 51 L35.1 51 L32 55 Z"} fill={COBALT} />
                    </g>
                    <g id={partId("body")} data-part="body">
                      <rect x={22} y={13} width={20} height={29} fill={PAPER} stroke={INK} strokeWidth={sw} strokeLinejoin="round" />
                      {small ? null : <path d="M22 17.5 H42" {...line} />}
                    </g>
                    <g id={partId("eraser")} data-part="eraser">
                      <path
                        d="M22 13 V10 A4 4 0 0 1 26 6 H38 A4 4 0 0 1 42 10 V13 Z"
                        fill={INK}
                        stroke={INK}
                        strokeWidth={sw}
                        strokeLinejoin="round"
                      />
                    </g>

                    <g id={partId("face")} data-part="face">
                      {small ? null : (
                        <>
                          <motion.path d="M25 23.4 L30 25" style={pivot("browL")} initial={false} animate={pose.browL} transition={poseT} {...line} />
                          <motion.path d="M34 25 L39 23.4" style={pivot("browR")} initial={false} animate={pose.browR} transition={poseT} {...line} />
                          <motion.path initial={false} animate={{ d: pose.mouth }} transition={morphT} {...line} />
                        </>
                      )}
                      <motion.g style={pivot("eyes")} initial={false} animate={pose.eyes} transition={poseT}>
                        <motion.g style={pivot("eyes")} initial={false} {...loop("eyes")}>
                          <g ref={blinkRef} style={{ transformBox: "view-box", transformOrigin: "32px 28.5px" }}>
                            <circle cx={small ? 27.6 : 28} cy={28.5} r={small ? 2.9 : 2.1} fill={INK} />
                            <circle cx={small ? 36.4 : 36} cy={28.5} r={small ? 2.9 : 2.1} fill={INK} />
                          </g>
                        </motion.g>
                      </motion.g>
                    </g>

                    <g id={partId("arms")} data-part="arms">
                      <motion.g style={pivot("armL")} initial={false} {...loop("armL")}>
                        <motion.path initial={false} animate={{ d: ARM_PATHS[state].L }} transition={morphT} {...line} />
                      </motion.g>
                      <motion.g style={pivot("armR")} initial={false} {...loop("armR")}>
                        <motion.path initial={false} animate={{ d: ARM_PATHS[state].R }} transition={morphT} {...line} />
                        <motion.g
                          id={partId("prop-card")}
                          data-part="prop-card"
                          initial={false}
                          animate={pose.card}
                          transition={poseT}
                        >
                          <g transform={small ? "scale(1.3)" : undefined}>
                            <rect x={-5.5} y={-7} width={11} height={14} rx={1.8} fill={PAPER} stroke={INK} strokeWidth={sw} />
                            <path d="M-2.8 0.2 L-0.8 2.4 L3 -2.6" fill="none" stroke={COBALT} strokeWidth={sw * 1.15} strokeLinecap="round" strokeLinejoin="round" />
                          </g>
                        </motion.g>
                      </motion.g>
                    </g>

                    <rect
                      x={20}
                      y={4}
                      width={24}
                      height={52}
                      fill="transparent"
                      style={{ pointerEvents: interactive ? "all" : "none", cursor: interactive ? "pointer" : undefined }}
                      onPointerDown={interactive ? onBodyPointerDown : undefined}
                    />
                  </motion.g>
                </motion.g>
              </motion.g>
            </motion.g>
          </g>

          <motion.path
            d={`M6 ${LEDGE_Y} H58`}
            {...line}
            initial={false}
            animate={{ opacity: pose.ledge === 0 ? 1 : 0 }}
            transition={policy.poseTransition === "spring" ? { duration: 0.2 } : INSTANT}
          />

          <g transform="translate(52 10)">
            <motion.g id={partId("prop-check")} data-part="prop-check" initial={false} animate={pose.sparkle} transition={poseT}>
              <motion.g initial={false} {...loop("sparkle")}>
                <path d="M-4 0 L-1.2 3 L4.4 -3.6" fill="none" stroke={COBALT} strokeWidth={sw * 1.25} strokeLinecap="round" strokeLinejoin="round" />
                <path d="M0 -9 V-6.6 M7.6 -5.6 L5.8 -4.4 M-7.4 -5 L-5.8 -4" fill="none" stroke={COBALT} strokeWidth={sw} strokeLinecap="round" />
              </motion.g>
            </motion.g>
          </g>

          <g data-part="think-dots">
            {[
              [47, 14],
              [51.5, 10.5],
              [56, 7],
            ].map(([cx, cy], index) => (
              <motion.circle
                key={cx}
                cx={cx}
                cy={cy}
                r={small ? 2.2 : 1.6}
                fill={COBALT}
                initial={false}
                animate={dotsOn ? (loopsLive ? { opacity: [0, 1, 1, 0] } : { opacity: 1 }) : { opacity: 0 }}
                transition={
                  dotsOn && loopsLive
                    ? { duration: 1.8, times: [0, 0.2, 0.75, 1], repeat: Number.POSITIVE_INFINITY, delay: index * 0.3, ease: "linear" }
                    : { duration: policy.loops ? 0.2 : 0 }
                }
              />
            ))}
          </g>
        </motion.g>
      </motion.g>
    </svg>
  );
}
