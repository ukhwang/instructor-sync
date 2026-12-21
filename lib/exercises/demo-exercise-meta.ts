/* ────────────────────────────────────────────────────────────
 * 시연용 운동 메타데이터: 주동근·협동근 태그 + 템포 3티어.
 *
 * - free-exercise-db(yuhonas/free-exercise-db, The Unlicense) 기반 초안(PR #21,
 *   `lib/exercises/free-exercise-db.ts`)에서 시연에 쓰는 동작만 골라 옮긴 정적 데이터다.
 *   PR #21 의 생성 파일·마이그레이션은 아직 main 에 없으므로 여기서는 필요한 값만 복사한다.
 *   PR #21 이 머지되면 이 목록은 그 파일의 FREE_EXERCISE_DB_DRAFTS 에서 읽도록 바꿀 수 있다.
 * - free-exercise-db 에 없는 앱 기본 동작(버드독 등)은 source 'app' 으로 따로 표시한다.
 * - 순수 데이터 + 순수 함수만 둔다. 네트워크·DB·저장소 접근 없음.
 * ──────────────────────────────────────────────────────────── */

export type TempoTier = "slow" | "normal" | "fast";

/** 1회당 초. 보통은 jw 시연 피드백(스쿼트가 너무 빠름)으로 3초 → 4초 (PR #21 은 아직 3초) */
export const TEMPO_TIER_SECONDS: Record<TempoTier, number> = { slow: 5, normal: 4, fast: 1.5 };

export const TEMPO_TIER_META: Record<TempoTier, { label: string; short: string; group: string; chip: string }> = {
  slow: { label: "느리게 5초", short: "느리게", group: "교정·코어", chip: "bg-sky-100 text-sky-800" },
  normal: { label: "보통 4초", short: "보통", group: "일반 근력", chip: "bg-emerald-100 text-emerald-800" },
  fast: { label: "빠르게 1.5초", short: "빠르게", group: "빠른 반복", chip: "bg-amber-100 text-amber-800" },
};

export const TEMPO_TIERS: readonly TempoTier[] = ["slow", "normal", "fast"];

export interface DemoExerciseMeta {
  /** 화면에 보이는 이름 */
  name: string;
  /** 이름 매칭용 별칭 (괄호·띄어쓰기는 무시하고 비교) */
  aliases: string[];
  /** 주동근 */
  primary: string[];
  /** 협동근 */
  synergists: string[];
  tempo: TempoTier;
  /** free-exercise-db 원본 id 또는 앱 기본 동작 */
  source: { kind: "free-exercise-db"; id: string } | { kind: "app" };
}

export const DEMO_EXERCISE_META: readonly DemoExerciseMeta[] = [
  // ── 교정·코어 (느리게 5초)
  {
    name: "버드독",
    aliases: ["버드독 (Bird Dog)", "Bird Dog"],
    primary: ["척추기립근"],
    synergists: ["둔근", "복근"],
    tempo: "slow",
    source: { kind: "app" },
  },
  {
    name: "데드버그",
    aliases: ["데드버그 (Dead Bug)", "데드버그 (Deadbug)", "Dead Bug"],
    primary: ["복근"],
    synergists: [],
    tempo: "slow",
    source: { kind: "free-exercise-db", id: "Dead_Bug" },
  },
  {
    name: "글루트 브릿지",
    aliases: ["글루트 브릿지 (Glute Bridge)", "Glute Bridge", "Butt Lift (Bridge)"],
    primary: ["둔근"],
    synergists: ["햄스트링"],
    tempo: "slow",
    source: { kind: "free-exercise-db", id: "Butt_Lift_Bridge" },
  },
  {
    name: "플랭크",
    aliases: ["플랭크 (기본)", "Plank"],
    primary: ["복근"],
    synergists: [],
    tempo: "slow",
    source: { kind: "free-exercise-db", id: "Plank" },
  },
  {
    name: "월 슬라이드",
    aliases: ["Wall Slide"],
    primary: ["전거근"],
    synergists: ["승모근"],
    tempo: "slow",
    source: { kind: "app" },
  },
  {
    name: "엎드려 Y-레이즈",
    aliases: ["Y-레이즈", "Prone Y Raise"],
    primary: ["승모근"],
    synergists: ["삼각근"],
    tempo: "slow",
    source: { kind: "app" },
  },
  {
    name: "사이드 라잉 클램쉘",
    aliases: ["클램쉘", "Clamshell"],
    primary: ["둔근"],
    synergists: [],
    tempo: "slow",
    source: { kind: "app" },
  },
  // ── 일반 근력 (보통 4초)
  {
    name: "덤벨 고블릿스쿼트",
    aliases: ["고블릿 스쿼트", "케틀벨 고블릿 스쿼트", "Goblet Squat"],
    primary: ["대퇴사두근"],
    synergists: ["둔근", "햄스트링", "종아리"],
    tempo: "normal",
    source: { kind: "free-exercise-db", id: "Goblet_Squat" },
  },
  {
    name: "기본 푸시업",
    aliases: ["기본 푸시업 (Push-Up)", "푸시업", "Pushups"],
    primary: ["가슴"],
    synergists: ["삼각근", "삼두근"],
    tempo: "normal",
    source: { kind: "free-exercise-db", id: "Pushups" },
  },
  {
    name: "미니 스쿼트 (벽 지지)",
    aliases: ["미니 스쿼트", "벽 스쿼트"],
    primary: ["대퇴사두근"],
    synergists: ["둔근"],
    tempo: "normal",
    source: { kind: "app" },
  },
  // ── 빠른 반복 (빠르게 1.5초)
  {
    name: "마운틴 클라이머",
    aliases: ["Mountain Climbers"],
    primary: ["대퇴사두근"],
    synergists: ["가슴", "햄스트링", "삼각근"],
    tempo: "fast",
    source: { kind: "free-exercise-db", id: "Mountain_Climbers" },
  },
  {
    name: "점핑 잭",
    aliases: ["Jumping Jacks"],
    primary: ["대퇴사두근"],
    synergists: ["종아리", "삼각근"],
    tempo: "fast",
    source: { kind: "free-exercise-db", id: "Jumping_Jacks" },
  },
];

/** 괄호 속 영문 이름·띄어쓰기·대소문자를 무시한 비교 키 */
export function exerciseNameKey(name: string): string {
  return name
    .replace(/\([^)]*\)/g, "")
    .replace(/[\s_\-·]/g, "")
    .toLowerCase();
}

const META_BY_KEY: ReadonlyMap<string, DemoExerciseMeta> = (() => {
  const map = new Map<string, DemoExerciseMeta>();
  for (const meta of DEMO_EXERCISE_META) {
    for (const label of [meta.name, ...meta.aliases]) {
      const key = exerciseNameKey(label);
      if (key && !map.has(key)) map.set(key, meta);
    }
  }
  return map;
})();

export function findDemoExerciseMeta(name: string | null | undefined): DemoExerciseMeta | null {
  if (!name) return null;
  const direct = META_BY_KEY.get(exerciseNameKey(name));
  if (direct) return direct;
  // "버드독 (Bird Dog)" 처럼 괄호 안이 영문 원어인 경우
  const inner = name.match(/\(([^)]*)\)/)?.[1];
  return inner ? META_BY_KEY.get(exerciseNameKey(inner)) ?? null : null;
}

/** 이름으로 템포 티어 초(1회당)를 찾는다. 모르는 동작이면 null (호출한 쪽 기본값을 쓴다). */
export function tempoSecondsForExercise(name: string | null | undefined): number | null {
  const meta = findDemoExerciseMeta(name);
  return meta ? TEMPO_TIER_SECONDS[meta.tempo] : null;
}

/** 티어별 대표 샘플 (시연 설명용) */
export function demoTempoSamples(tier: TempoTier, limit = 3): DemoExerciseMeta[] {
  return DEMO_EXERCISE_META.filter((meta) => meta.tempo === tier).slice(0, limit);
}
