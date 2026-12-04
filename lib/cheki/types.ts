/**
 * 체키(Cheki) 마스코트 — 공용 타입과 Zod 스키마.
 *
 * 체키는 24×36 픽셀 연필 캐릭터다. 장면(scene)은 "프레임 번호 → 상태" 함수로 정의되고,
 * 엔진(lib/cheki/engine.ts)이 상태를 픽셀 그리드로 그린 뒤 캔버스에 찍는다.
 * 확정 사양: docs/CHEKI_CHARACTER_SPEC.md
 */
import { z } from "zod";

/** 앱에서 재생할 수 있는 장면 이름. 새 장면은 여기와 scenes.ts 에 함께 추가한다. */
export const CHEKI_SCENES = ["idle", "suspicious", "redCard", "check", "whistle", "cool", "bandage", "alarm"] as const;

export const ChekiSceneSchema = z.enum(CHEKI_SCENES);
export type ChekiScene = z.infer<typeof ChekiSceneSchema>;

/** <Cheki /> 입력 검증용. scale 은 정수배만 허용 (픽셀이 뭉개지지 않게). */
export const ChekiPropsSchema = z.object({
  scene: ChekiSceneSchema,
  scale: z.number().int().min(2).max(12).default(6),
  /** 대기 구간 반복 횟수. 앱 모션 규칙(무한 반복 없음)에 따라 유한값만 허용 */
  holdLoops: z.number().int().min(0).max(6).default(2),
});
export type ChekiPropsInput = z.input<typeof ChekiPropsSchema>;

export type Point = readonly [number, number];
export type Hex = `#${string}`;

export type BrowKey = "base" | "twitch" | "strict" | "sus" | "sus2" | "happy" | "worry" | "sleepy";
export type EyeKey = "dot" | "blink" | "look" | "sus" | "happy" | "line";
export type MouthKey = "smirk" | "hmm" | "hmm2" | "flat" | "open" | "o" | "wavy" | "none";

/** 픽셀을 찍는 레이어 이름. ch=캐릭터(변형 적용), u=바닥 월드, o=화면 앞 월드 */
export type LayerKey = "B" | "U" | "Wo";

export interface DrawApi {
  /** 캐릭터 좌표계(몸과 함께 이동·회전) */
  B: (x: number, y: number, c: Hex) => void;
  /** 월드 좌표계, 캐릭터 뒤(바닥) */
  U: (x: number, y: number, c: Hex) => void;
  /** 월드 좌표계, 캐릭터 앞(화면 유리) */
  Wo: (x: number, y: number, c: Hex) => void;
  F: (pts: readonly Point[], c: Hex, dy?: number) => void;
  ring: (x0: number, y0: number, w: number, h: number, c: Hex, dy?: number) => void;
  /** 외곽선(K)을 자동으로 두른 채우기 */
  blob: (pts: readonly Point[], c: Hex, layer?: LayerKey) => void;
}

export type DrawFn = (api: DrawApi) => void;

/** 한 프레임의 상태. 모든 좌표는 캐릭터 그리드(24×36) 기준. */
export interface FrameState {
  dx: number;
  dy: number;
  /** 바닥 높이 (그림자 위치). 기본 0 */
  gy?: number;
  brow: BrowKey;
  eye: EyeKey;
  mouth: MouthKey;
  /** 오른손 위치(2×2). null 이면 기본 팔 */
  front: readonly Point[] | null;
  /** 양팔 만세 */
  up?: boolean;
  blush?: boolean;
  /** 광각 줌 배율, 어안 왜곡 강도(0~0.6) */
  zoom: number;
  k: number;
  /** 줌 중심 (캐릭터 좌표). 기본 얼굴 */
  za?: Point | null;
  /** 몸 회전(도), 축척. 기준점은 연필심 끝 */
  rot?: number;
  sx?: number;
  sy?: number;
  /** 화면 흔들림 (그리드 단위) */
  shake?: Point;
  /** 배경 번쩍임 색 */
  flash?: Hex | null;
  /** 잔상으로 남길 과거 dx 들 */
  ghosts?: readonly number[];
  draw?: DrawFn;
  world?: DrawFn;
  under?: DrawFn;
  /** 개발용 단계 라벨 (화면에 노출하지 않음) */
  label?: string;
}

export interface SceneDef {
  /** 한국어 이름 (문서·프리뷰용) */
  name: string;
  /** 앱에서 트리거되는 순간 */
  moment: string;
  /** 전체 프레임 수 */
  length: number;
  /** 끝난 뒤 되돌아갈 대기 구간 시작 프레임 */
  holdFrom: number;
  frame: (t: number) => FrameState;
}
