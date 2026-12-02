import type { CheckyState } from "./states";
import type { ZoneKind } from "./zones";

/**
 * 경로별 체키 장면.
 * - coach(/app, /demo): 자유 배회. 무입력 25초면 째려보기, 로딩이면 생각, 탭 복귀면 기지개.
 * - quiet(/h/*): 회원 화면. 하단 모서리에서만 가끔 빼꼼/가만히. 운동 진행 중에는 멈춘다(data-checky-still).
 * - off: 그 밖의 화면(랜딩·로그인·리포트·/checky 기본값)에는 띄우지 않는다.
 */
export type CheckySceneMode = "coach" | "quiet" | "off";

export interface CheckyScene {
  readonly mode: CheckySceneMode;
  readonly zones: readonly ZoneKind[];
  /** 도착했을 때 무작위로 고를 동작 */
  readonly arrival: readonly CheckyState[];
  /** 다음 이동까지 기다리는 시간 범위(ms) */
  readonly moveEveryMs: readonly [number, number];
  /** 입력이 없을 때 째려보기까지(ms). null 이면 하지 않음 */
  readonly nudgeAfterMs: number | null;
  readonly thinkOnLoading: boolean;
  readonly stretchOnReturn: boolean;
  readonly lines: readonly string[];
}

export const COACH_LINES = [
  "숙제는 냈어요?",
  "기록 안 하면 안 한 거예요.",
  "체크는 제가 합니다.",
  "회원님 어제 숙제, 봤죠?",
  "오늘 한 명만 더 챙겨요.",
  "자세는 말로 말고 링크로.",
] as const;

export const MEMBER_LINES = [
  "천천히 해도 돼요.",
  "아프면 '못함'도 괜찮아요.",
  "한 세트씩, 차근차근.",
  "다 하면 체크해 드릴게요.",
] as const;

const OFF: CheckyScene = {
  mode: "off",
  zones: [],
  arrival: ["idle"],
  moveEveryMs: [0, 0],
  nudgeAfterMs: null,
  thinkOnLoading: false,
  stretchOnReturn: false,
  lines: [],
};

const COACH: CheckyScene = {
  mode: "coach",
  zones: ["corner-left", "corner-right", "header", "gutter"],
  arrival: ["idle", "peek", "stretch", "rest"],
  moveEveryMs: [8000, 20000],
  nudgeAfterMs: 25000,
  thinkOnLoading: true,
  stretchOnReturn: true,
  lines: COACH_LINES,
};

const QUIET: CheckyScene = {
  mode: "quiet",
  zones: ["corner-left", "corner-right"],
  arrival: ["peek", "idle"],
  moveEveryMs: [24000, 40000],
  nudgeAfterMs: null,
  thinkOnLoading: false,
  stretchOnReturn: false,
  lines: MEMBER_LINES,
};

function under(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

export function sceneForPath(pathname: string | null | undefined): CheckyScene {
  if (!pathname) return OFF;
  if (under(pathname, "/app") || under(pathname, "/demo")) return COACH;
  if (pathname.startsWith("/h/")) return QUIET;
  return OFF;
}

/** /checky 갤러리의 '배회 켜기' 토글처럼 장면을 강제로 켤 때 쓰는 기본 장면 */
export const COACH_SCENE = COACH;

/** 레이어 청크를 받을 필요가 있는 경로인지(갤러리 토글을 위해 /checky 포함) */
export function routeMayShowChecky(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return sceneForPath(pathname).mode !== "off" || under(pathname, "/checky");
}
