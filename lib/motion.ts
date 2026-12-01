/**
 * 모션 규칙 (Figma '모션 규칙 · 피클 코드 기준' 카드 수치 그대로)
 *
 * - transform(x·y·scale)과 opacity 만 움직인다 → GPU 합성, 60fps.
 * - layout/width/height/top 같은 레이아웃 속성은 애니메이션하지 않는다.
 * - 딜레이 없음(목록 stagger 만 예외, 처음 한 번).
 * - 무한 반복 없음. 시스템 '동작 줄이기'는 globals.css 와 MotionConfig 가 처리한다.
 */
import type { Transition, Variants } from "motion/react";

/** 공통 감속 곡선 — 빠르게 출발해 부드럽게 멈춘다 */
export const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

/** 화면·탭 전환: opacity + y 8→0, 0.22s */
export const PAGE_TRANSITION: Transition = { duration: 0.22, ease: EASE_OUT };

/** 화면 밀어넣기(상세 진입): 0.28s */
export const PUSH_TRANSITION: Transition = { duration: 0.28, ease: EASE_OUT };

/** 바텀시트: spring damping 34 · stiffness 340 · mass 0.9 */
export const SHEET_SPRING: Transition = { type: "spring", damping: 34, stiffness: 340, mass: 0.9 };

/** 시트 뒤 배경: 0.2s 페이드 */
export const BACKDROP_TRANSITION: Transition = { duration: 0.2, ease: "easeOut" };

/** 카드 이동·긴급 배너 등장: spring 26/320 (반복 없음) */
export const CARD_SPRING: Transition = { type: "spring", damping: 26, stiffness: 320 };

/** 완료 체크·숫자 톡: spring 15/500 */
export const POP_SPRING: Transition = { type: "spring", damping: 15, stiffness: 500 };

/** 누름 피드백: scale 0.98, 0.15s */
export const PRESS_SCALE = 0.98;
export const PRESS_TRANSITION: Transition = { duration: 0.15, ease: EASE_OUT };

/** 목록 stagger: 항목 0.28s, 0.05s 간격 (처음 진입 때만) */
export const LIST_ITEM_DURATION = 0.28;
export const LIST_STAGGER = 0.05;

export const pageVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -4 },
};

export const listContainerVariants: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: LIST_STAGGER } },
};

export const listItemVariants: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: LIST_ITEM_DURATION, ease: EASE_OUT } },
};
