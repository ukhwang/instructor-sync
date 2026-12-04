"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CHEKI_FPS, SCENES } from "@/lib/cheki/scenes";
import type { ChekiScene, FrameState } from "@/lib/cheki/types";

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const mq = window.matchMedia(REDUCED_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}
const getReducedMotion = () => window.matchMedia(REDUCED_QUERY).matches;

function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}
const getHidden = () => document.hidden;

/** 재생 위치(t) → 장면 프레임 번호. 끝나면 대기 구간(holdFrom~length-1)을 돈다 */
export function sceneFrameIndex(t: number, length: number, holdFrom: number): number {
  if (t < length) return t;
  const span = Math.max(1, length - holdFrom);
  return holdFrom + ((t - length) % span);
}

export interface ChekiPlayer {
  state: FrameState;
  /** 재생이 끝나 대표 자세로 멈췄는지 */
  finished: boolean;
}

/**
 * 장면을 7fps 로 재생한다.
 * - 대기 구간은 holdLoops 번만 반복하고 대표 자세(holdFrom 프레임)에서 멈춘다 → 무한 반복 없음.
 * - '동작 줄이기' 설정이면 처음부터 대표 자세 한 장만 보여준다.
 * - 탭이 숨겨지면 멈춘다.
 * - paused 면 화면에 보이지 않는 동안이라 타이머를 돌리지 않는다 (플로팅 체키의 숨김 이동).
 * 장면을 바꾸거나 다시 틀 때는 부모가 key 를 바꿔 이 훅의 상태를 새로 만든다.
 */
export function useChekiPlayer(
  scene: ChekiScene,
  holdLoops: number,
  onEnd?: () => void,
  paused = false,
): ChekiPlayer {
  const def = SCENES[scene];
  const reduced = useSyncExternalStore(subscribeReducedMotion, getReducedMotion, () => false);
  const hidden = useSyncExternalStore(subscribeVisibility, getHidden, () => false);
  const total = def.length + holdLoops * (def.length - def.holdFrom);
  const [t, setT] = useState<number>(0);
  const finished = reduced || t >= total;

  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  }, [onEnd]);

  useEffect(() => {
    if (finished || hidden || paused) return;
    const id = window.setInterval(() => setT((prev) => prev + 1), 1000 / CHEKI_FPS);
    return () => window.clearInterval(id);
  }, [finished, hidden, paused]);

  useEffect(() => {
    if (finished) onEndRef.current?.();
  }, [finished]);

  const state = useMemo(
    () => def.frame(finished ? def.holdFrom : sceneFrameIndex(t, def.length, def.holdFrom)),
    [def, finished, t],
  );
  return { state, finished };
}
