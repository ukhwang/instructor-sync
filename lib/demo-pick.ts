/* ────────────────────────────────────────────────────────────
 * 체험 모드: 원장이 고른 운동을 회원 음성 코치(/h/demo-token)로 넘기는 주소 규칙.
 *
 * - 고른 운동은 주소의 `pick` 값 하나에 담긴다: `이름~세트~횟수` 를 쉼표로 잇는다.
 *   예) pick=버드독 (Bird Dog)~3~10회,플랭크~2~30초
 * - `pick` 이 없으면 회원 화면은 지금까지와 똑같은 기본 데모 숙제(버드독·글루트 브릿지·데드버그)를 쓴다.
 *   그래서 음성 켬·끔 비교 실험 링크(?exp=1&voice=on|off)는 바뀌지 않는다.
 * - 서버는 이 이름을 운동 카탈로그(master-db·데모 메타)에서 다시 찾아, 찾은 동작만 숙제로 만든다.
 * - 이 파일은 브라우저·서버 어디서나 쓰는 순수 함수만 둔다(카탈로그 본체는 불러오지 않는다).
 * ──────────────────────────────────────────────────────────── */

export const DEMO_PICK_PARAM = "pick";
/** lib/demo-seed.ts 의 DEMO_MEMBER_HOMEWORK_PATH 와 같은 값(이 파일은 다른 모듈을 불러오지 않는다). */
const DEMO_MEMBER_HOMEWORK_PATH = "/h/demo-token";
export const DEMO_PICK_MAX_ITEMS = 3;
const NAME_MAX = 40;

export interface DemoPickItem {
  name: string;
  sets: number;
  /** "10회" 또는 "30초" */
  reps: string;
}

function cleanName(raw: string): string {
  return raw
    .replace(/[~,;=&#?%<>"'`\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NAME_MAX)
    .trim();
}

/** "10회" · "10" · "30초" · "30s" → "10회" / "30초". 이상한 값이면 null. */
export function normalizePickReps(raw: string | number | null | undefined): string | null {
  const text = String(raw ?? "").trim().replace(/^(?:좌우|양쪽|각|한쪽)\s*/, "");
  // "10회 (각)" · "10-12회" 처럼 뒤에 붙은 설명은 무시하고 앞의 숫자와 단위만 쓴다.
  const match = /^(\d{1,3})(?:\s*-\s*\d{1,3})?\s*(회|초|s|sec)?(?:\s*\(.*\))?$/i.exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  const seconds = match[2] === "초" || /^s/i.test(match[2] ?? "");
  if (seconds) return value >= 5 && value <= 300 ? `${value}초` : null;
  return value >= 1 && value <= 100 ? `${value}회` : null;
}

function normalizeSets(raw: number | string | null | undefined): number | null {
  const value = typeof raw === "number" ? raw : Number(String(raw ?? "").trim());
  if (!Number.isInteger(value) || value < 1 || value > 10) return null;
  return value;
}

/** 형식만 검사해 정리한다(카탈로그 확인은 서버가 따로 한다). 잘못된 항목은 버린다. */
export function sanitizeDemoPick(items: ReadonlyArray<{ name: string; sets: number | string; reps: string | number }>): DemoPickItem[] {
  const out: DemoPickItem[] = [];
  for (const item of items) {
    if (out.length >= DEMO_PICK_MAX_ITEMS) break;
    const name = cleanName(item.name ?? "");
    const sets = normalizeSets(item.sets);
    const reps = normalizePickReps(item.reps);
    if (!name || sets === null || reps === null) continue;
    out.push({ name, sets, reps });
  }
  return out;
}

export function encodeDemoPick(items: ReadonlyArray<DemoPickItem>): string {
  return sanitizeDemoPick(items)
    .map((item) => `${item.name}~${item.sets}~${item.reps}`)
    .join(",");
}

export function parseDemoPick(raw: string | null | undefined): DemoPickItem[] {
  if (!raw) return [];
  const text = String(raw).slice(0, 400);
  const parts = text
    .split(",")
    .map((part) => part.split("~"))
    .filter((fields) => fields.length === 3)
    .map(([name, sets, reps]) => ({ name, sets, reps }));
  return sanitizeDemoPick(parts);
}

export function readDemoPickFromSearch(search: string): DemoPickItem[] {
  try {
    return parseDemoPick(new URLSearchParams(search).get(DEMO_PICK_PARAM));
  } catch {
    return [];
  }
}

/** 음성 로그·CSV 조건 문자열에 붙일 짧은 표시. 예) "버드독3x10회+플랭크2x30초" */
export function demoPickSignature(items: ReadonlyArray<DemoPickItem>): string | null {
  if (items.length === 0) return null;
  return items
    .map((item) => `${item.name.replace(/\s*\([^)]*\)\s*$/, "").replace(/[^\p{L}\p{N}]/gu, "")}${item.sets}x${item.reps}`)
    .join("+")
    .slice(0, 120);
}

/** 같은 고른 운동은 같은 숙제 id → 이어하기 위치도 기본 데모와 섞이지 않는다. */
export function demoPickHomeworkId(items: ReadonlyArray<DemoPickItem>): string {
  const text = encodeDemoPick(items);
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `demo-hw-pick-${hash.toString(36)}`;
}

export interface DemoVoicePathOptions {
  voice?: "on" | "off";
  quick?: boolean;
}

/** 고른 운동으로 음성 코치를 여는 주소. 고른 운동이 없으면 기본 실험 링크와 같다. */
export function demoVoicePath(items: ReadonlyArray<DemoPickItem>, options: DemoVoicePathOptions = {}): string {
  const params = new URLSearchParams();
  params.set("exp", "1");
  params.set("voice", options.voice ?? "on");
  if (options.quick) params.set("quick", "1");
  const pick = encodeDemoPick(items);
  if (pick) params.set(DEMO_PICK_PARAM, pick);
  return `${DEMO_MEMBER_HOMEWORK_PATH}?${params.toString()}`;
}

/** 지금 주소에서 고른 운동만 빼서 기본 데모로 돌아가는 주소(다른 값은 그대로). */
export function withoutDemoPick(search: string): string {
  const params = new URLSearchParams(search);
  params.delete(DEMO_PICK_PARAM);
  const rest = params.toString();
  return rest ? `?${rest}` : "?";
}
