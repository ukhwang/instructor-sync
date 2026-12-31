import { z } from "zod";

/* ────────────────────────────────────────────────────────────
 * 불편 부위 체크 / 컨디션 리포트 — 공용 구역 정의·스키마·단일 파서
 *
 * 원칙
 *  * DB(workouts.discomfort_entries / workout_items.discomfort_entries /
 *    homework_logs.payload.discomfort_report), 회원 화면(/h/[token]),
 *    원장 화면 4곳(ReviewQueue, SessionBriefingCard, UrgentBanner, 수업 준비),
 *    체험 모드(/demo, /h/demo-token)가 모두 이 파일의 스키마와 단일 파서만 쓴다.
 *  * 외부 이미지 URL·스크립트 0건. PR #25 자체 제작 SVG 팔레트(#F5F6F8 / #111111 / #2563EB) 계승.
 *  * 의료법 안전 표현만 사용한다('불편 부위 체크', '컨디션 리포트', '운동 중단 후 전문가/병원 확인 권장').
 * ──────────────────────────────────────────────────────────── */

export const ANATOMICAL_VIEWS = ["back_lumbar_pelvis", "back_neck_shoulder"] as const;
export type AnatomicalView = (typeof ANATOMICAL_VIEWS)[number];

export const DISCOMFORT_VIEWS = ["back_lumbar_pelvis", "back_neck_shoulder", "other"] as const;
export type DiscomfortView = (typeof DISCOMFORT_VIEWS)[number];

export const DISCOMFORT_SYMPTOMS = ["tight", "sharp", "tingle"] as const;
export type DiscomfortSymptom = (typeof DISCOMFORT_SYMPTOMS)[number];

export const DISCOMFORT_SIDES = ["L", "R", "B"] as const;
export type DiscomfortSide = (typeof DISCOMFORT_SIDES)[number];

export const SCORE_SOURCES = ["mapped", "user"] as const;
export type DiscomfortScoreSource = (typeof SCORE_SOURCES)[number];

export const DISCOMFORT_ENTRY_SOURCES = ["live", "survey"] as const;
export type DiscomfortEntrySource = (typeof DISCOMFORT_ENTRY_SOURCES)[number];

export interface SymptomMeta {
  code: DiscomfortSymptom;
  label: string;
  shortLabel: string;
  hint: string;
  mappedScore: 3 | 6 | 8;
  severity: 1 | 2 | 3;
  alertReason: "sharp_discomfort" | "numbness" | null;
  tone: "neutral" | "warning" | "danger";
}

export const SYMPTOM_META: Record<DiscomfortSymptom, SymptomMeta> = {
  tight: {
    code: "tight",
    label: "뻐근·뭉침",
    shortLabel: "뻐근·뭉침",
    hint: "단순 근육 자극",
    mappedScore: 3,
    severity: 1,
    alertReason: null,
    tone: "neutral",
  },
  sharp: {
    code: "sharp",
    label: "시큰·걸림",
    shortLabel: "시큰·걸림",
    hint: "관절 부하 주의",
    mappedScore: 6,
    severity: 2,
    alertReason: "sharp_discomfort",
    tone: "warning",
  },
  tingle: {
    code: "tingle",
    label: "찌릿·저림",
    shortLabel: "찌릿·저림",
    hint: "즉시 중단 권장",
    mappedScore: 8,
    severity: 3,
    alertReason: "numbness",
    tone: "danger",
  },
};

/** 찌릿·저림(tingle) 선택 시 즉시 노출하는 고정 중단 안내 문구 */
export const DISCOMFORT_STOP_NOTICE =
  "지금은 운동을 멈춰주세요. 찌릿·저림 느낌이 있으면 운동 중단 후 전문가/병원 확인을 권장해요.";

/** 시큰·걸림(sharp) 선택 시 노출하는 주의 안내 문구 */
export const DISCOMFORT_CAUTION_NOTICE =
  "편한 범위까지만 진행해 주세요. 시큰·걸림 기록을 원장님께 바로 전달할게요.";

export interface BodyZoneSpec {
  id: string;
  view: AnatomicalView;
  label: string;
  shortLabel: string;
  /** public.body_parts.id 와 1:1 대응 */
  bodyPartId: string;
  side: DiscomfortSide;
  /** viewBox="0 0 300 400" 내 해부학 구역 SVG path (모든 구역 최소 53×62 이상 → 모바일 44×44px 이상 보장) */
  path: string;
  /** 터치 영역 최소 크기 검증용 바운딩 박스 (viewBox 기준) */
  hitBounds: { x: number; y: number; width: number; height: number };
  /** 구역 안 라벨 기준점 */
  labelPos: { x: number; y: number };
}

export interface BodyViewSpec {
  id: AnatomicalView;
  tabLabel: string;
  title: string;
  /** 인체 후면 외곽 실루엣 path (#FFFFFF 면 + #111111 2px 선) */
  silhouettePaths: readonly string[];
  /** 해부학 기준선(척추 중심선·골반 능선·견갑 윤곽 등, 장식 아닌 위치 인지 보조) */
  guidePaths: readonly string[];
  zones: readonly BodyZoneSpec[];
}

export const BODY_MAP_VIEWS: Record<AnatomicalView, BodyViewSpec> = {
  back_lumbar_pelvis: {
    id: "back_lumbar_pelvis",
    tabLabel: "허리·골반",
    title: "허리·골반 후면",
    silhouettePaths: [
      // 등 하부 → 허리 잘록한 곡선 → 골반·둔부 → 허벅지 상단 후면 실루엣
      "M 64 68 C 66 104, 72 136, 72 164 C 72 188, 54 214, 52 254 C 50 296, 56 338, 62 376 L 144 376 L 148 334 L 152 334 L 156 376 L 238 376 C 244 338, 250 296, 248 254 C 246 214, 228 188, 228 164 C 228 136, 234 104, 236 68 Z",
    ],
    guidePaths: [
      // 척추 중심선 + 장골능(골반 위 경계) + 둔부 주름선
      "M 150 76 L 150 242",
      "M 76 190 Q 114 176 146 196",
      "M 224 190 Q 186 176 154 196",
      "M 150 256 L 150 334",
      "M 68 344 Q 108 358 144 338",
      "M 232 344 Q 192 358 156 338",
    ],
    zones: [
      {
        id: "lumbar_left",
        view: "back_lumbar_pelvis",
        label: "허리 왼쪽",
        shortLabel: "허리 좌",
        bodyPartId: "lower_back",
        side: "L",
        path: "M 74 102 L 121 102 L 121 182 L 70 182 C 74 156, 74 128, 74 102 Z",
        hitBounds: { x: 70, y: 102, width: 53, height: 80 },
        labelPos: { x: 96, y: 142 },
      },
      {
        id: "lumbar_center",
        view: "back_lumbar_pelvis",
        label: "허리 중앙",
        shortLabel: "허리 중앙",
        bodyPartId: "lower_back",
        side: "B",
        path: "M 123 98 L 177 98 L 177 182 L 123 182 Z",
        hitBounds: { x: 123, y: 98, width: 54, height: 84 },
        labelPos: { x: 150, y: 140 },
      },
      {
        id: "lumbar_right",
        view: "back_lumbar_pelvis",
        label: "허리 오른쪽",
        shortLabel: "허리 우",
        bodyPartId: "lower_back",
        side: "R",
        path: "M 179 102 L 226 102 C 226 128, 226 156, 230 182 L 179 182 Z",
        hitBounds: { x: 177, y: 102, width: 53, height: 80 },
        labelPos: { x: 204, y: 142 },
      },
      {
        id: "sacroiliac_left",
        view: "back_lumbar_pelvis",
        label: "골반 위(천장) 왼쪽",
        shortLabel: "골반 위 좌",
        bodyPartId: "si_joint",
        side: "L",
        path: "M 66 186 L 147 186 L 147 248 L 56 248 C 58 222, 62 202, 66 186 Z",
        hitBounds: { x: 56, y: 186, width: 91, height: 62 },
        labelPos: { x: 103, y: 218 },
      },
      {
        id: "sacroiliac_right",
        view: "back_lumbar_pelvis",
        label: "골반 위(천장) 오른쪽",
        shortLabel: "골반 위 우",
        bodyPartId: "si_joint",
        side: "R",
        path: "M 153 186 L 234 186 C 238 202, 242 222, 244 248 L 153 248 Z",
        hitBounds: { x: 153, y: 186, width: 91, height: 62 },
        labelPos: { x: 197, y: 218 },
      },
      {
        id: "glute_left",
        view: "back_lumbar_pelvis",
        label: "엉덩이(둔근) 왼쪽",
        shortLabel: "엉덩이 좌",
        bodyPartId: "glute",
        side: "L",
        path: "M 55 252 L 147 252 L 147 346 C 118 354, 80 350, 59 338 C 54 312, 53 280, 55 252 Z",
        hitBounds: { x: 54, y: 252, width: 93, height: 96 },
        labelPos: { x: 102, y: 300 },
      },
      {
        id: "glute_right",
        view: "back_lumbar_pelvis",
        label: "엉덩이(둔근) 오른쪽",
        shortLabel: "엉덩이 우",
        bodyPartId: "glute",
        side: "R",
        path: "M 153 252 L 245 252 C 247 280, 246 312, 241 338 C 220 350, 182 354, 153 346 Z",
        hitBounds: { x: 153, y: 252, width: 93, height: 96 },
        labelPos: { x: 198, y: 300 },
      },
    ],
  },
  back_neck_shoulder: {
    id: "back_neck_shoulder",
    tabLabel: "목·어깨",
    title: "목·어깨 후면",
    silhouettePaths: [
      // 뒷머리 → 목 → 승모·양쪽 어깨 → 등 상·중부 후면 실루엣
      "M 118 68 C 118 48, 182 48, 182 68 C 182 86, 176 98, 176 116 C 176 138, 206 154, 246 172 C 266 182, 272 208, 270 268 L 238 268 L 234 374 L 66 374 L 62 268 L 30 268 C 28 208, 34 182, 54 172 C 94 154, 124 138, 124 116 C 124 98, 118 86, 118 68 Z",
    ],
    guidePaths: [
      // 경추·흉추 중심선 + 좌우 견갑골 외곽 가이드
      "M 150 96 L 150 354",
      "M 96 202 C 88 242, 96 286, 126 306",
      "M 204 202 C 212 242, 204 286, 174 306",
    ],
    zones: [
      {
        id: "neck_center",
        view: "back_neck_shoulder",
        label: "뒷목 중앙",
        shortLabel: "뒷목 중앙",
        bodyPartId: "neck",
        side: "B",
        path: "M 123 96 L 177 96 L 177 168 L 123 168 Z",
        hitBounds: { x: 123, y: 96, width: 54, height: 72 },
        labelPos: { x: 150, y: 133 },
      },
      {
        id: "neck_trap_left",
        view: "back_neck_shoulder",
        label: "목·승모 왼쪽",
        shortLabel: "목·승모 좌",
        bodyPartId: "trapezius",
        side: "L",
        path: "M 121 122 L 121 184 L 62 184 L 62 162 C 84 150, 106 138, 121 122 Z",
        hitBounds: { x: 62, y: 122, width: 59, height: 64 },
        labelPos: { x: 93, y: 162 },
      },
      {
        id: "neck_trap_right",
        view: "back_neck_shoulder",
        label: "목·승모 오른쪽",
        shortLabel: "목·승모 우",
        bodyPartId: "trapezius",
        side: "R",
        path: "M 179 122 C 194 138, 216 150, 238 162 L 238 184 L 179 184 Z",
        hitBounds: { x: 179, y: 122, width: 59, height: 64 },
        labelPos: { x: 207, y: 162 },
      },
      {
        id: "shoulder_back_left",
        view: "back_neck_shoulder",
        label: "어깨 뒤 왼쪽",
        shortLabel: "어깨 뒤 좌",
        bodyPartId: "shoulder",
        side: "L",
        path: "M 54 174 L 91 188 L 91 272 L 32 272 C 30 220, 36 186, 54 174 Z",
        hitBounds: { x: 32, y: 174, width: 59, height: 98 },
        labelPos: { x: 62, y: 228 },
      },
      {
        id: "shoulder_back_right",
        view: "back_neck_shoulder",
        label: "어깨 뒤 오른쪽",
        shortLabel: "어깨 뒤 우",
        bodyPartId: "shoulder",
        side: "R",
        path: "M 246 174 C 264 186, 270 220, 268 272 L 209 272 L 209 188 Z",
        hitBounds: { x: 209, y: 174, width: 59, height: 98 },
        labelPos: { x: 238, y: 228 },
      },
      {
        id: "scapula_medial_left",
        view: "back_neck_shoulder",
        label: "날개뼈 안쪽 왼쪽",
        shortLabel: "날개뼈 좌",
        bodyPartId: "scapula",
        side: "L",
        path: "M 94 188 L 148 188 L 148 316 L 94 316 Z",
        hitBounds: { x: 94, y: 188, width: 54, height: 128 },
        labelPos: { x: 121, y: 252 },
      },
      {
        id: "scapula_medial_right",
        view: "back_neck_shoulder",
        label: "날개뼈 안쪽 오른쪽",
        shortLabel: "날개뼈 우",
        bodyPartId: "scapula",
        side: "R",
        path: "M 152 188 L 206 188 L 206 316 L 152 316 Z",
        hitBounds: { x: 152, y: 188, width: 54, height: 128 },
        labelPos: { x: 179, y: 252 },
      },
    ],
  },
};

const ZONE_BY_ID: ReadonlyMap<string, BodyZoneSpec> = new Map(
  ANATOMICAL_VIEWS.flatMap((view) => BODY_MAP_VIEWS[view].zones.map((zone) => [zone.id, zone] as const)),
);

export function getBodyZoneSpec(zoneId: string): BodyZoneSpec | undefined {
  return ZONE_BY_ID.get(zoneId);
}

/* ── 공용 JSONB 스키마 (workouts / workout_items / homework_logs 공용) ── */

export const discomfortEntrySchema = z
  .object({
    view: z.enum(DISCOMFORT_VIEWS),
    zone_id: z.string().min(2).max(40).regex(/^[a-z][a-z0-9_]{1,39}$/),
    body_part_id: z.string().min(2).max(32).regex(/^[a-z][a-z0-9_]{1,31}$/),
    side: z.enum(DISCOMFORT_SIDES).nullable().default(null),
    symptom: z.enum(DISCOMFORT_SYMPTOMS),
    pain_score: z.number().int().min(0).max(10).optional(),
    score_source: z.enum(SCORE_SOURCES).default("mapped"),
    custom_area: z.string().trim().max(40).nullable().default(null),
    homework_item_id: z.string().min(1).max(64).nullable().default(null),
    exercise_id: z.string().uuid().nullable().default(null),
    exercise_name: z.string().trim().max(120).nullable().default(null),
    source: z.enum(DISCOMFORT_ENTRY_SOURCES).default("survey"),
  })
  .transform((entry) => {
    const mappedScore = SYMPTOM_META[entry.symptom].mappedScore;
    const painScore =
      entry.score_source === "user" && typeof entry.pain_score === "number"
        ? entry.pain_score
        : mappedScore;
    const customArea = entry.view === "other" ? (entry.custom_area?.trim() || null) : null;
    const exerciseName = entry.exercise_name?.trim() || null;
    return {
      ...entry,
      pain_score: painScore,
      custom_area: customArea,
      exercise_name: exerciseName,
    };
  })
  .refine((entry) => (entry.view === "other" ? Boolean(entry.custom_area) && entry.body_part_id === "other" : true), {
    message: "기타 부위 이름을 입력해주세요",
  });

export type DiscomfortEntry = z.output<typeof discomfortEntrySchema>;
export type DiscomfortEntryInput = z.input<typeof discomfortEntrySchema>;

export const discomfortReportSchema = z.object({
  version: z.literal(1),
  entries: z.array(discomfortEntrySchema).min(1).max(16),
});

export type DiscomfortReport = z.output<typeof discomfortReportSchema>;
export type DiscomfortReportInput = z.input<typeof discomfortReportSchema>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * 단일 공용 파서.
 * - workouts.discomfort_entries / workout_items.discomfort_entries ({ version: 1, entries })
 * - homework_logs.payload ({ discomfort_report: { version: 1, entries }, ... })
 * 두 형태를 모두 받아 검증된 DiscomfortReport 또는 null 로 돌려준다.
 */
export function parseDiscomfortReport(raw: unknown): DiscomfortReport | null {
  if (!isPlainObject(raw)) return null;
  const candidate = isPlainObject(raw.discomfort_report) ? raw.discomfort_report : raw;
  const parsed = discomfortReportSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

/** 배열에서 최고 심각도(tingle > sharp > tight, 동률 시 점수 높은 순) 1건을 고른다 (DB 미러링과 동일 규칙). */
export function pickTopDiscomfortEntry(entries: ReadonlyArray<DiscomfortEntry>): DiscomfortEntry | null {
  if (entries.length === 0) return null;
  let best = entries[0];
  for (let i = 1; i < entries.length; i += 1) {
    const candidate = entries[i];
    const bestRank = SYMPTOM_META[best.symptom].severity;
    const candRank = SYMPTOM_META[candidate.symptom].severity;
    if (candRank > bestRank || (candRank === bestRank && candidate.pain_score > best.pain_score)) {
      best = candidate;
    }
  }
  return best;
}

export function maxDiscomfortSymptom(report: DiscomfortReport | null | undefined): DiscomfortSymptom | null {
  if (!report || report.entries.length === 0) return null;
  const top = pickTopDiscomfortEntry(report.entries);
  return top ? top.symptom : null;
}

/** 미니 썸네일에 그릴 대표 해부학 뷰(가장 심각한 증상이 있는 도면 우선, 기타만 있으면 허리·골반 기본). */
export function pickPrimaryAnatomicalView(report: DiscomfortReport | null | undefined): AnatomicalView {
  if (!report) return "back_lumbar_pelvis";
  const anatomical = report.entries.filter(
    (entry): entry is DiscomfortEntry & { view: AnatomicalView } =>
      entry.view === "back_lumbar_pelvis" || entry.view === "back_neck_shoulder",
  );
  const top = pickTopDiscomfortEntry(anatomical);
  return top ? (top.view as AnatomicalView) : "back_lumbar_pelvis";
}

export function discomfortEntryKey(entry: Pick<DiscomfortEntry, "zone_id" | "custom_area" | "homework_item_id">): string {
  return `${entry.zone_id}|${entry.custom_area ?? ""}|${entry.homework_item_id ?? ""}`;
}

/** 운동 중 기록 + 완료 직후 추가/수정 기록을 중복 없이 합친다(뒤에 들어온 항목이 같은 구역을 덮어쓴다). */
export function mergeDiscomfortEntries(
  older: ReadonlyArray<DiscomfortEntry>,
  newer: ReadonlyArray<DiscomfortEntry>,
): DiscomfortEntry[] {
  const map = new Map<string, DiscomfortEntry>();
  for (const entry of older) map.set(discomfortEntryKey(entry), entry);
  for (const entry of newer) map.set(discomfortEntryKey(entry), entry);
  return [...map.values()].slice(0, 16);
}

/** 구역 이름 (색상 없이 글자만 읽어도 부위가 명확하도록 좌/우 포함) */
export function formatDiscomfortZoneName(entry: Pick<DiscomfortEntry, "view" | "zone_id" | "custom_area">): string {
  if (entry.view === "other") {
    return entry.custom_area ? `기타(${entry.custom_area})` : "기타";
  }
  const zone = getBodyZoneSpec(entry.zone_id);
  return zone ? zone.shortLabel : entry.zone_id;
}

/** 태그 문구: "허리 우 · 시큰·걸림" */
export function formatDiscomfortEntryTag(entry: DiscomfortEntry): string {
  return `${formatDiscomfortZoneName(entry)} · ${SYMPTOM_META[entry.symptom].label}`;
}

/** 유발 동작 요약: 중복 제거 후 최대 2개 동작명 */
export function summarizeTriggerExercises(report: DiscomfortReport | null | undefined): string | null {
  if (!report) return null;
  const names = [
    ...new Set(
      report.entries
        .map((entry) => entry.exercise_name?.replace(/\s*\([^)]*\)\s*$/, "").trim() || null)
        .filter((name): name is string => Boolean(name)),
    ),
  ];
  if (names.length === 0) return null;
  return names.length <= 2 ? names.join(" · ") : `${names.slice(0, 2).join(" · ")} 외 ${names.length - 2}개`;
}

/**
 * 수업 전 첫마디·3초 브리핑 자동 인용 문구 (결정론적, 의료법 금지어 0건).
 * 예: "글루트 브릿지 하실 때 허리 오른쪽 시큰·걸림을 남겨주셨죠. 오늘 그 부위 컨디션부터 먼저 확인하고 시작할게요."
 */
export function formatDiscomfortOpeningLine(memberName: string, report: DiscomfortReport): string {
  const ordered = [...report.entries].sort(
    (a, b) => SYMPTOM_META[b.symptom].severity - SYMPTOM_META[a.symptom].severity,
  );
  const top = ordered[0];
  if (!top) {
    return `${memberName}님, 오늘 수업 시작 전 컨디션부터 먼저 확인해볼게요.`;
  }
  const zoneFull =
    top.view === "other"
      ? top.custom_area || "불편 부위"
      : getBodyZoneSpec(top.zone_id)?.label ?? top.zone_id;
  const symptomLabel = SYMPTOM_META[top.symptom].label;
  const extraCount = ordered.length - 1;
  const targetDesc =
    extraCount > 0 ? `${zoneFull} ${symptomLabel} 외 ${extraCount}곳` : `${zoneFull} ${symptomLabel}`;
  const exercisePrefix = top.exercise_name
    ? `${top.exercise_name.replace(/\s*\([^)]*\)\s*$/, "").trim()} 하실 때 `
    : "지난 운동 중 ";

  if (top.symptom === "tingle") {
    return `${memberName}님, ${exercisePrefix}${targetDesc} 기록을 남겨주셔서 바로 확인했어요. 오늘은 무리한 동작 없이 컨디션 확인부터 조심스럽게 진행할게요.`;
  }
  return `${memberName}님, ${exercisePrefix}${targetDesc}을 남겨주셨죠. 오늘은 그 부위 컨디션부터 먼저 체크하고 편한 범위로 맞춰볼게요.`;
}

/**
 * 기존 schedule-server / feedback-note 호환용 짧은 부위 라벨(1~10자, 최대 8개).
 */
export function toShortPainAreaLabels(entries: ReadonlyArray<DiscomfortEntry>): string[] {
  const labels = entries.map((entry) => {
    if (entry.view === "other") return (entry.custom_area || "기타").slice(0, 10);
    const zone = getBodyZoneSpec(entry.zone_id);
    return (zone ? zone.shortLabel : "기타").slice(0, 10);
  });
  return [...new Set(labels)].slice(0, 8);
}

/** discomfort_entries → DB 위험 알림 사유 목록 (데모 모드·클라이언트 즉시 판정 공용) */
export function deriveDiscomfortAlertReasons(entries: ReadonlyArray<DiscomfortEntry>): string[] {
  const reasons = new Set<string>();
  for (const entry of entries) {
    if (entry.symptom === "tingle") reasons.add("numbness");
    if (entry.symptom === "sharp") reasons.add("sharp_discomfort");
    if (entry.score_source === "user" && entry.pain_score >= 7) reasons.add("pain_high");
  }
  return [...reasons].sort();
}
