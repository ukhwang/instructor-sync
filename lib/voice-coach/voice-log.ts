/**
 * 음성 코치 실험 로그 (산업공학종합설계 탐색 실험용).
 *
 * 무엇을 재나
 * - count/cue: 구령·안내 음성이 "요청된 시각"과 "실제로 소리가 나기 시작한 시각"의 차이,
 *   3초 안에 소리가 안 난 누락, 같은 카운트를 두 번 낸 중복.
 * - perf: 세트(한쪽 블록) 단위 수행 기록 — 시작·끝, 완료 여부, 멈춤, 중간 종료.
 * - survey: 종료 후 3문항(1~5점, 건너뛰기 가능).
 *
 * 정의 (보고서와 같은 문장으로 고정)
 * - 카운트 1회 = 구령 1번 재생 요청.
 * - 지연 latency_ms = played_at - requested_at. 두 값 모두 performance.now() ms.
 *   played_at 은 <audio> 의 `playing` 이벤트 / 말하기 합성의 `onstart` / AudioBuffer 예약 시각
 *   기준이다(play() 호출 시각이 아니다).
 * - 누락 = 요청 후 3초 안에 재생 시작이 없음 → success=false, fail_reason=timeout.
 * - 중복 = 같은 블록·count_index 를 2번 이상 요청(dup_request=true),
 *   또는 요청 1번에 재생 시작이 2번 이상 찍힘(played_count ≥ 2, 소리가 두 번 남).
 * - 한 이벤트는 한 번만 마감한다. 폴백(media→buffer→tts)은 같은 요청으로 이어 기록하고
 *   requested_at 은 그대로 둔다.
 *
 * 저장: localStorage `voice-log-v1`, 최대 2000행, 실패해도 운동은 계속된다.
 * 운영 DB 에는 쓰지 않는다.
 */

import { DEMO_PICK_PARAM, demoPickSignature, parseDemoPick } from "@/lib/demo-pick";

export const VOICE_LOG_STORAGE_KEY = "voice-log-v1";
/** 빠른 시연(quick=1) 기록만 따로 두는 키. 실험 기록(VOICE_LOG_STORAGE_KEY)과 섞이지 않는다. */
export const VOICE_LOG_QUICK_STORAGE_KEY = "voice-log-v1-quick";
/** 원장이 고른 운동(pick=…)으로 돈 기록. 기본 데모 숙제로 한 실험 기록과 섞이지 않는다. */
export const VOICE_LOG_PICK_STORAGE_KEY = "voice-log-v1-pick";
export const VOICE_LOG_PICK_QUICK_STORAGE_KEY = "voice-log-v1-pick-quick";
export const VOICE_LOG_MAX_ROWS = 2000;
export const VOICE_LOG_TIMEOUT_MS = 3000;

export type VoiceEventType = "count" | "cue";
export type VoiceSource = "media" | "buffer" | "tts" | "none";
export type VoiceFailReason = "error" | "canceled" | "timeout";
export type VoiceRowType = VoiceEventType | "perf" | "survey";
export type OutputKind = "speaker" | "bluetooth" | "wired" | "unknown";
export type BrowserKind = "kakaotalk" | "naver" | "samsung" | "chrome" | "safari" | "firefox" | "other";
export type OsKind = "ios" | "android" | "desktop" | "other";

/** 한 줄 = CSV 한 행. 행 종류에 맞지 않는 칸은 null. */
export interface VoiceLogRow {
  event_id: string;
  session_id: string;
  type: VoiceRowType;
  condition: string;
  voice: "on" | "off";
  audio: "wav" | "tts";
  beep: "on" | "off";
  browser: BrowserKind;
  os: OsKind;
  output: OutputKind;
  tag: string | null;
  // 위치
  item_index: number | null;
  /** 세션 안에서 n번째 운동 블록(세트, 양쪽 동작은 한쪽이 한 블록). 0부터 */
  set_index: number | null;
  /** 그 동작 안에서 몇 번째 세트인지. 0부터 */
  item_set: number | null;
  side: "none" | "left" | "right" | null;
  // count / cue
  count_index: number | null;
  is_last: boolean | null;
  set_complete: boolean | null;
  played_count: number | null;
  requested_at: number | null;
  played_at: number | null;
  requested_iso: string | null;
  latency_ms: number | null;
  source: VoiceSource | null;
  success: boolean | null;
  fail_reason: VoiceFailReason | null;
  dup_request: boolean | null;
  ctx_state: string | null;
  output_latency_ms: number | null;
  output_timestamp: string | null;
  text: string | null;
  // perf (set)
  perf_kind: "set" | "session" | null;
  effort_kind: "reps" | "hold" | null;
  set_started_at: string | null;
  set_ended_at: string | null;
  set_duration_ms: number | null;
  paused_ms: number | null;
  /** '세트 시작' 화면이 뜬 뒤 회원이 누르기까지 (회원이 정하는 값) */
  start_wait_ms: number | null;
  planned_reps: number | null;
  completed: boolean | null;
  /** 세트가 어떻게 끝났나. auto_timer = 앱 타이머가 끝냄(회원이 누르지 않음) */
  end_mode: string | null;
  pause_count: number | null;
  abandoned_at_rep: number | null;
  // perf (session)
  session_started_at: string | null;
  session_ended_at: string | null;
  sets_completed: number | null;
  sets_planned: number | null;
  // survey
  q1: number | null;
  q2: number | null;
  q3: number | null;
  skipped: boolean | null;
}

export const VOICE_LOG_COLUMNS: readonly (keyof VoiceLogRow)[] = [
  "event_id", "session_id", "type", "condition", "voice", "audio", "beep", "browser", "os", "output", "tag",
  "item_index", "set_index", "item_set", "side",
  "count_index", "is_last", "set_complete", "played_count", "requested_at", "played_at", "requested_iso",
  "latency_ms", "source", "success", "fail_reason", "dup_request", "ctx_state", "output_latency_ms",
  "output_timestamp", "text",
  "perf_kind", "effort_kind", "set_started_at", "set_ended_at", "set_duration_ms", "paused_ms", "start_wait_ms",
  "planned_reps", "completed", "end_mode", "pause_count", "abandoned_at_rep",
  "session_started_at", "session_ended_at", "sets_completed", "sets_planned",
  "q1", "q2", "q3", "skipped",
];

// ───────────────────────────── 실험 설정 (URL) ─────────────────────────────

export interface VoiceExperimentConfig {
  /** URL 에 실험 파라미터가 하나라도 있을 때만 켠다. 일반 회원 화면은 그대로. */
  enabled: boolean;
  voice: "on" | "off";
  forceTts: boolean;
  beep: "on" | "off";
  output: OutputKind;
  tag: string | null;
  browser: BrowserKind;
  os: OsKind;
  /**
   * 발표 영상 녹화용 빠른 시연(URL `quick=1`). 휴식·반복을 줄여 돌리고, 기록은 실험 기록과
   * 다른 저장소(`voice-log-v1-quick`)에 남는다. 실험 파라미터가 아니라서 이것만으로 시험 모드를 켜지 않는다.
   */
  quick?: boolean;
  /**
   * 체험 모드에서 원장이 고른 운동(URL `pick=…`)의 짧은 표시. 없으면 null/undefined(기본 데모 숙제).
   * 조건 문자열에 `pick=…` 로 남고, 기록은 `voice-log-v1-pick` 저장소에 따로 쌓인다.
   */
  pick?: string | null;
}

const EXPERIMENT_PARAMS = ["exp", "voice", "forceTts", "forcetts", "beep", "out", "cond"];

function truthy(value: string | null): boolean {
  return value !== null && /^(1|true|on|yes)$/i.test(value.trim());
}

/** 주소에 빠른 시연(quick=1)이 붙었는지. 실험 모드와 상관없이 본다. */
export function isQuickDemoSearch(search: string): boolean {
  try {
    return truthy(new URLSearchParams(search).get("quick"));
  } catch {
    return false;
  }
}

export function detectBrowser(ua: string): BrowserKind {
  if (/KAKAOTALK/i.test(ua)) return "kakaotalk";
  if (/NAVER\(inapp/i.test(ua)) return "naver";
  if (/SamsungBrowser/i.test(ua)) return "samsung";
  if (/Firefox|FxiOS/i.test(ua)) return "firefox";
  if (/CriOS|Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return "chrome";
  if (/Safari\//i.test(ua) && /Version\//i.test(ua)) return "safari";
  return "other";
}

export function detectOs(ua: string): OsKind {
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  if (/Android/i.test(ua)) return "android";
  if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) return "desktop";
  return "other";
}

export function parseOutput(value: string | null): OutputKind {
  const v = (value ?? "").trim().toLowerCase();
  if (v === "speaker" || v === "spk" || v === "스피커") return "speaker";
  if (v === "bt" || v === "bluetooth" || v === "블루투스") return "bluetooth";
  if (v === "wired" || v === "유선") return "wired";
  return "unknown";
}

function cleanTag(value: string | null): string | null {
  const v = (value ?? "").trim().slice(0, 40).replace(/[^\p{L}\p{N}_.-]/gu, "");
  return v || null;
}

export function readVoiceExperimentConfig(search: string, userAgent: string): VoiceExperimentConfig {
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(search);
  } catch {
    params = new URLSearchParams();
  }
  const enabled = EXPERIMENT_PARAMS.some((key) => params.has(key));
  const voiceRaw = (params.get("voice") ?? "").trim().toLowerCase();
  const beepRaw = (params.get("beep") ?? "").trim().toLowerCase();
  return {
    enabled,
    voice: voiceRaw === "off" || voiceRaw === "0" ? "off" : "on",
    forceTts: truthy(params.get("forceTts") ?? params.get("forcetts")),
    beep: beepRaw === "off" || beepRaw === "0" ? "off" : "on",
    output: parseOutput(params.get("out")),
    tag: cleanTag(params.get("cond")),
    browser: detectBrowser(userAgent),
    os: detectOs(userAgent),
    quick: truthy(params.get("quick")),
    pick: demoPickSignature(parseDemoPick(params.get(DEMO_PICK_PARAM))),
  };
}

/** 음성 코칭 흐름 버전 — 기록을 버전별로 나눠 보기 위해 조건 문자열 끝에 남긴다. */
export const VOICE_COACH_FLOW_VERSION = "3";

export function conditionLabel(config: Pick<VoiceExperimentConfig, "browser" | "os" | "output" | "forceTts" | "voice" | "beep" | "tag" | "quick" | "pick">): string {
  const parts = [
    `browser=${config.browser}`,
    `os=${config.os}`,
    `out=${config.output}`,
    `audio=${config.forceTts ? "tts" : "wav"}`,
    `voice=${config.voice}`,
    `beep=${config.beep}`,
  ];
  if (config.tag) parts.push(`tag=${config.tag}`);
  // 빠른 시연 기록은 조건 문자열로도 실험 기록과 구분된다(정식 실험 행은 그대로).
  if (config.quick) parts.push("quick=1");
  // 원장이 고른 운동으로 돈 기록은 고른 운동 목록이 조건에 남는다.
  if (config.pick) parts.push(`pick=${config.pick}`);
  // 음성 코칭 흐름 버전: 3 = Melo 목소리 + 시작 전 준비 7초 + 버티기 매초 세기 + 보통 템포 4초 (12/21 저녁)
  parts.push(`ver=${VOICE_COACH_FLOW_VERSION}`);
  return parts.join(";");
}

// ───────────────────────────── 저장소 ─────────────────────────────

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function defaultStorage(): StorageLike | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * 빠른 시연 기록용 저장소. 같은 localStorage 를 쓰되 실험 기록 키를 시연 전용 키로 바꿔 읽고 쓴다.
 * 그래서 시연 중 '초기화'를 눌러도 실험 기록은 지워지지 않는다.
 */
function remappedStorage(base: StorageLike | null, targetKey: string): StorageLike | null {
  if (!base) return null;
  const mapKey = (key: string) => (key === VOICE_LOG_STORAGE_KEY ? targetKey : key);
  return {
    getItem: (key) => base.getItem(mapKey(key)),
    setItem: (key, value) => base.setItem(mapKey(key), value),
    removeItem: (key) => base.removeItem(mapKey(key)),
  };
}

export function quickDemoStorage(base: StorageLike | null = defaultStorage()): StorageLike | null {
  return remappedStorage(base, VOICE_LOG_QUICK_STORAGE_KEY);
}

/** 원장이 고른 운동 체험 기록용 저장소(빠른 시연이면 그 안에서도 따로). */
export function pickDemoStorage(base: StorageLike | null = defaultStorage(), quick = false): StorageLike | null {
  return remappedStorage(base, quick ? VOICE_LOG_PICK_QUICK_STORAGE_KEY : VOICE_LOG_PICK_STORAGE_KEY);
}

/** 설정에 맞는 기록 저장소: 고른 운동·빠른 시연이면 각각 전용, 아니면 기본(실험) 저장소. */
export function voiceLogStorageFor(config: Pick<VoiceExperimentConfig, "quick" | "pick">): StorageLike | null {
  if (config.pick) return pickDemoStorage(defaultStorage(), Boolean(config.quick));
  return config.quick ? quickDemoStorage() : defaultStorage();
}

export function readVoiceLog(storage: StorageLike | null = defaultStorage()): VoiceLogRow[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(VOICE_LOG_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as VoiceLogRow[]) : [];
  } catch {
    return [];
  }
}

function writeVoiceLog(rows: VoiceLogRow[], storage: StorageLike | null): boolean {
  if (!storage) return false;
  const trimmed = rows.length > VOICE_LOG_MAX_ROWS ? rows.slice(rows.length - VOICE_LOG_MAX_ROWS) : rows;
  try {
    storage.setItem(VOICE_LOG_STORAGE_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    return false;
  }
}

/** 새 행은 붙이고, 같은 event_id 는 덮어쓴다(마감 뒤 중복 재생 갱신용). */
export function upsertVoiceLogRow(row: VoiceLogRow, storage: StorageLike | null = defaultStorage()): boolean {
  const rows = readVoiceLog(storage);
  const at = rows.findIndex((existing) => existing.event_id === row.event_id);
  if (at >= 0) rows[at] = row;
  else rows.push(row);
  return writeVoiceLog(rows, storage);
}

export function clearVoiceLog(storage: StorageLike | null = defaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(VOICE_LOG_STORAGE_KEY);
  } catch {
    // ignore
  }
}

// ───────────────────────────── CSV ─────────────────────────────

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "number" ? (Number.isFinite(value) ? String(Math.round(value * 10) / 10) : "") : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function voiceLogToCsv(rows: readonly VoiceLogRow[]): string {
  const lines = [VOICE_LOG_COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(VOICE_LOG_COLUMNS.map((column) => csvCell(row[column])).join(","));
  }
  return lines.join("\n");
}

// ───────────────────────────── 기록기 ─────────────────────────────

export interface AudioContextLike {
  state?: string;
  outputLatency?: number;
  getOutputTimestamp?: () => { contextTime?: number; performanceTime?: number };
}

export interface VoiceLoggerDeps {
  storage?: StorageLike | null;
  now?: () => number;
  isoNow?: () => string;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
  randomId?: () => string;
}

export interface VoiceRequestInput {
  type: VoiceEventType;
  itemIndex: number | null;
  setIndex: number | null;
  itemSet: number | null;
  side: "none" | "left" | "right" | null;
  countIndex?: number | null;
  isLast?: boolean;
  text?: string | null;
  source: VoiceSource;
  ctx?: AudioContextLike | null;
}

export interface VoiceRequestHandle {
  readonly eventId: string;
  /** 소리가 나기 시작했다(`playing`/onstart/버퍼 예약). 두 번째부터는 played_count 만 는다. */
  played(source: VoiceSource, ctx?: AudioContextLike | null): void;
  /** 다음 경로로 넘어간다(media→buffer→tts). requested_at 은 그대로. */
  fallback(source: VoiceSource): void;
  failed(reason: VoiceFailReason): void;
}

interface PendingRequest {
  row: VoiceLogRow;
  closed: boolean;
  timer: unknown;
}

export interface SetStartInput {
  itemIndex: number;
  itemSet: number;
  side: "none" | "left" | "right";
  effortKind: "reps" | "hold";
  plannedReps: number;
}

export interface VoiceLogger {
  readonly sessionId: string;
  readonly config: VoiceExperimentConfig;
  setOutput(output: OutputKind): void;
  request(input: VoiceRequestInput): VoiceRequestHandle;
  /** 일시정지·화면 이탈 시 아직 소리가 안 난 요청을 canceled 로 마감 */
  cancelPending(): void;
  readyShown(): void;
  setStarted(input: SetStartInput): number;
  pause(): void;
  resume(): void;
  /** 블록을 마감한다. completed = 타이머가 끝까지 돌았나 */
  setEnded(endMode: string, completed: boolean, atRep: number | null): void;
  sessionEnded(reason: string, setsCompleted: number, setsPlanned: number): void;
  survey(answers: { q1: number | null; q2: number | null; q3: number | null } | null): void;
}

function makeRandomId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID().slice(0, 8);
  } catch {
    // fall through
  }
  return Math.random().toString(36).slice(2, 10);
}

function baseRow(sessionId: string, config: VoiceExperimentConfig, type: VoiceRowType, eventId: string): VoiceLogRow {
  return {
    event_id: eventId,
    session_id: sessionId,
    type,
    condition: conditionLabel(config),
    voice: config.voice,
    audio: config.forceTts ? "tts" : "wav",
    beep: config.beep,
    browser: config.browser,
    os: config.os,
    output: config.output,
    tag: config.tag,
    item_index: null, set_index: null, item_set: null, side: null,
    count_index: null, is_last: null, set_complete: null, played_count: null,
    requested_at: null, played_at: null, requested_iso: null, latency_ms: null,
    source: null, success: null, fail_reason: null, dup_request: null, ctx_state: null,
    output_latency_ms: null, output_timestamp: null, text: null,
    perf_kind: null, effort_kind: null, set_started_at: null, set_ended_at: null, set_duration_ms: null,
    paused_ms: null, start_wait_ms: null, planned_reps: null, completed: null, end_mode: null,
    pause_count: null, abandoned_at_rep: null,
    session_started_at: null, session_ended_at: null, sets_completed: null, sets_planned: null,
    q1: null, q2: null, q3: null, skipped: null,
  };
}

function readOutputTiming(ctx: AudioContextLike | null | undefined): { latency: number | null; stamp: string | null; state: string | null } {
  if (!ctx) return { latency: null, stamp: null, state: null };
  let latency: number | null = null;
  let stamp: string | null = null;
  try {
    if (typeof ctx.outputLatency === "number" && Number.isFinite(ctx.outputLatency)) latency = ctx.outputLatency * 1000;
  } catch {
    // 미지원
  }
  try {
    if (typeof ctx.getOutputTimestamp === "function") {
      const ts = ctx.getOutputTimestamp();
      if (ts && (typeof ts.contextTime === "number" || typeof ts.performanceTime === "number")) {
        stamp = `ctx=${(ts.contextTime ?? 0).toFixed(3)}s;perf=${(ts.performanceTime ?? 0).toFixed(1)}ms`;
      }
    }
  } catch {
    // 미지원
  }
  return { latency, stamp, state: typeof ctx.state === "string" ? ctx.state : null };
}

function clampScore(value: number | null): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  const n = Math.round(value);
  return n >= 1 && n <= 5 ? n : null;
}

export function createVoiceLogger(config: VoiceExperimentConfig, deps: VoiceLoggerDeps = {}): VoiceLogger {
  const storage = deps.storage === undefined ? defaultStorage() : deps.storage;
  const now = deps.now ?? (() => (typeof performance !== "undefined" ? performance.now() : Date.now()));
  const isoNow = deps.isoNow ?? (() => new Date().toISOString());
  const setTimer = deps.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const clearTimer = deps.clearTimer ?? ((handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  const randomId = deps.randomId ?? makeRandomId;

  let current: VoiceExperimentConfig = { ...config };
  const sessionId = `vs-${randomId()}`;
  const sessionStartedIso = isoNow();
  let seq = 0;
  const nextId = (prefix: string) => `${sessionId}-${prefix}${(seq++).toString().padStart(4, "0")}`;
  const pending = new Set<PendingRequest>();
  const requestedKeys = new Map<string, number>();

  // 블록(세트) 상태
  let readyAt: number | null = null;
  let block: {
    row: VoiceLogRow;
    startedAt: number;
    pauses: number;
    pausedMs: number;
    pausedAt: number | null;
  } | null = null;
  let blockSeq = 0;
  let sessionClosed = false;

  const persist = (row: VoiceLogRow) => {
    upsertVoiceLogRow(row, storage);
  };

  const close = (entry: PendingRequest, success: boolean, reason: VoiceFailReason | null) => {
    if (entry.closed) return;
    entry.closed = true;
    if (entry.timer !== null) clearTimer(entry.timer);
    entry.timer = null;
    pending.delete(entry);
    entry.row.success = success;
    entry.row.fail_reason = success ? null : reason;
    if (!success) {
      entry.row.played_at = null;
      entry.row.latency_ms = null;
    }
    persist(entry.row);
  };

  const request = (input: VoiceRequestInput): VoiceRequestHandle => {
    const id = nextId(input.type === "count" ? "c" : "q");
    const row = baseRow(sessionId, current, input.type, id);
    const requestedAt = now();
    const timing = readOutputTiming(input.ctx);
    row.item_index = input.itemIndex;
    row.set_index = input.setIndex;
    row.item_set = input.itemSet;
    row.side = input.side;
    row.count_index = input.type === "count" ? input.countIndex ?? null : null;
    row.is_last = input.type === "count" ? Boolean(input.isLast) : null;
    row.set_complete = false;
    row.played_count = 0;
    row.requested_at = requestedAt;
    row.requested_iso = isoNow();
    row.source = input.source;
    row.ctx_state = timing.state;
    row.output_latency_ms = timing.latency;
    row.text = input.text ?? null;
    if (input.type === "count" && input.countIndex !== null && input.countIndex !== undefined) {
      const key = `${input.setIndex}:${input.side}:${input.countIndex}`;
      const seen = requestedKeys.get(key) ?? 0;
      requestedKeys.set(key, seen + 1);
      row.dup_request = seen > 0;
    } else {
      row.dup_request = false;
    }

    const entry: PendingRequest = { row, closed: false, timer: null };
    pending.add(entry);
    entry.timer = setTimer(() => {
      entry.timer = null;
      if (!entry.closed && (entry.row.played_count ?? 0) === 0) close(entry, false, "timeout");
    }, VOICE_LOG_TIMEOUT_MS);

    return {
      eventId: id,
      played(source, ctx) {
        const count = (entry.row.played_count ?? 0) + 1;
        entry.row.played_count = count;
        if (count === 1 && !entry.closed) {
          const playedAt = now();
          const playedTiming = readOutputTiming(ctx ?? input.ctx);
          entry.row.played_at = playedAt;
          entry.row.latency_ms = playedAt - requestedAt;
          entry.row.source = source;
          if (playedTiming.latency !== null) entry.row.output_latency_ms = playedTiming.latency;
          entry.row.output_timestamp = playedTiming.stamp;
          if (playedTiming.state) entry.row.ctx_state = playedTiming.state;
          close(entry, true, null);
          return;
        }
        // 이미 마감된 이벤트: 소리가 또 났다(중복 재생) — 횟수만 갱신.
        persist(entry.row);
      },
      fallback(source) {
        if (entry.closed) return;
        entry.row.source = source;
      },
      failed(reason) {
        if (entry.closed) return;
        close(entry, false, reason);
      },
    };
  };

  const finishBlock = (endMode: string, completed: boolean, atRep: number | null) => {
    if (!block) return;
    const endedAt = now();
    if (block.pausedAt !== null) {
      block.pausedMs += endedAt - block.pausedAt;
      block.pausedAt = null;
    }
    const row = block.row;
    row.set_ended_at = isoNow();
    row.set_duration_ms = endedAt - block.startedAt;
    row.paused_ms = block.pausedMs;
    row.pause_count = block.pauses;
    row.completed = completed;
    row.set_complete = completed;
    row.end_mode = endMode;
    row.abandoned_at_rep = completed ? null : atRep;
    persist(row);
    block = null;
  };

  return {
    sessionId,
    get config() {
      return current;
    },
    setOutput(output) {
      current = { ...current, output };
    },
    request,
    cancelPending() {
      for (const entry of [...pending]) {
        if ((entry.row.played_count ?? 0) === 0) close(entry, false, "canceled");
      }
    },
    readyShown() {
      readyAt = now();
    },
    setStarted(input) {
      if (block) finishBlock("restarted", false, null);
      const startedAt = now();
      const index = blockSeq++;
      const row = baseRow(sessionId, current, "perf", nextId("s"));
      row.perf_kind = "set";
      row.item_index = input.itemIndex;
      row.set_index = index;
      row.item_set = input.itemSet;
      row.side = input.side;
      row.effort_kind = input.effortKind;
      row.planned_reps = input.plannedReps;
      row.set_started_at = isoNow();
      row.start_wait_ms = readyAt !== null ? startedAt - readyAt : null;
      row.session_started_at = sessionStartedIso;
      readyAt = null;
      block = { row, startedAt, pauses: 0, pausedMs: 0, pausedAt: null };
      return index;
    },
    pause() {
      if (!block || block.pausedAt !== null) return;
      block.pauses += 1;
      block.pausedAt = now();
    },
    resume() {
      if (!block || block.pausedAt === null) return;
      block.pausedMs += now() - block.pausedAt;
      block.pausedAt = null;
    },
    setEnded: finishBlock,
    sessionEnded(reason, setsCompleted, setsPlanned) {
      if (sessionClosed) return;
      sessionClosed = true;
      finishBlock(reason, false, null);
      for (const entry of [...pending]) {
        if ((entry.row.played_count ?? 0) === 0) close(entry, false, "canceled");
      }
      const row = baseRow(sessionId, current, "perf", nextId("e"));
      row.perf_kind = "session";
      row.session_started_at = sessionStartedIso;
      row.session_ended_at = isoNow();
      row.sets_completed = setsCompleted;
      row.sets_planned = setsPlanned;
      row.end_mode = reason;
      row.completed = reason === "finished";
      persist(row);
    },
    survey(answers) {
      const row = baseRow(sessionId, current, "survey", nextId("v"));
      row.session_started_at = sessionStartedIso;
      row.q1 = clampScore(answers?.q1 ?? null);
      row.q2 = clampScore(answers?.q2 ?? null);
      row.q3 = clampScore(answers?.q3 ?? null);
      row.skipped = answers === null || (row.q1 === null && row.q2 === null && row.q3 === null);
      persist(row);
    },
  };
}

// ───────────────────────────── 요약 ─────────────────────────────

export interface LatencyStats {
  n: number;
  mean: number | null;
  median: number | null;
  p95: number | null;
  max: number | null;
}

export interface CountSummary {
  condition: string;
  requests: number;
  success: number;
  failed: number;
  missing: number;
  canceled: number;
  errors: number;
  duplicates: number;
  latency: LatencyStats;
}

export interface VoiceModeSummary {
  voice: "on" | "off";
  sessions: number;
  setsStarted: number;
  setsCompleted: number;
  completionRate: number | null;
  setDurationMean: number | null;
  setDurationSd: number | null;
  startWaitMean: number | null;
  pausesPerSet: number | null;
  autoTimerEnds: number;
  surveyN: number;
  q1Mean: number | null;
  q2Mean: number | null;
  q3Mean: number | null;
}

export interface VoiceLogSummary {
  overall: CountSummary;
  byCondition: CountSummary[];
  byVoice: VoiceModeSummary[];
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

function sd(values: number[]): number | null {
  if (values.length < 2) return values.length === 1 ? 0 : null;
  const m = mean(values) as number;
  return Math.sqrt(values.reduce((acc, v) => acc + (v - m) ** 2, 0) / (values.length - 1));
}

/** 최근순위(nearest-rank) 백분위 */
function percentile(sorted: number[], p: number): number | null {
  if (!sorted.length) return null;
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length - 1, Math.max(0, rank - 1))];
}

export function latencyStats(values: number[]): LatencyStats {
  const sorted = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (!sorted.length) return { n: 0, mean: null, median: null, p95: null, max: null };
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return { n: sorted.length, mean: mean(sorted), median, p95: percentile(sorted, 95), max: sorted[sorted.length - 1] };
}

function summarizeCounts(condition: string, rows: VoiceLogRow[]): CountSummary {
  const latencies: number[] = [];
  let success = 0;
  let missing = 0;
  let canceled = 0;
  let errors = 0;
  let duplicates = 0;
  for (const row of rows) {
    if (row.success) {
      success += 1;
      if (typeof row.latency_ms === "number") latencies.push(row.latency_ms);
    } else if (row.fail_reason === "timeout") missing += 1;
    else if (row.fail_reason === "canceled") canceled += 1;
    else if (row.fail_reason === "error") errors += 1;
    if (row.dup_request || (row.played_count ?? 0) >= 2) duplicates += 1;
  }
  return {
    condition,
    requests: rows.length,
    success,
    failed: rows.length - success,
    missing,
    canceled,
    errors,
    duplicates,
    latency: latencyStats(latencies),
  };
}

function summarizeVoiceMode(voice: "on" | "off", rows: VoiceLogRow[]): VoiceModeSummary {
  const sets = rows.filter((row) => row.type === "perf" && row.perf_kind === "set");
  const sessions = new Set(rows.map((row) => row.session_id));
  const completed = sets.filter((row) => row.completed);
  const durations = completed.map((row) => row.set_duration_ms).filter((v): v is number => typeof v === "number");
  const waits = sets.map((row) => row.start_wait_ms).filter((v): v is number => typeof v === "number");
  const pauses = sets.map((row) => row.pause_count ?? 0);
  const surveys = rows.filter((row) => row.type === "survey" && !row.skipped);
  const scores = (key: "q1" | "q2" | "q3") => surveys.map((row) => row[key]).filter((v): v is number => typeof v === "number");
  return {
    voice,
    sessions: sessions.size,
    setsStarted: sets.length,
    setsCompleted: completed.length,
    completionRate: sets.length ? completed.length / sets.length : null,
    setDurationMean: mean(durations),
    setDurationSd: sd(durations),
    startWaitMean: mean(waits),
    pausesPerSet: sets.length ? mean(pauses) : null,
    autoTimerEnds: sets.filter((row) => row.end_mode === "auto_timer").length,
    surveyN: surveys.length,
    q1Mean: mean(scores("q1")),
    q2Mean: mean(scores("q2")),
    q3Mean: mean(scores("q3")),
  };
}

/** count 만 지연·누락·중복을 집계한다(cue 는 제외). perf/survey 는 음성 켬/끔별로. */
export function summarizeVoiceLog(rows: readonly VoiceLogRow[]): VoiceLogSummary {
  const counts = rows.filter((row) => row.type === "count");
  const groups = new Map<string, VoiceLogRow[]>();
  for (const row of counts) {
    const list = groups.get(row.condition) ?? [];
    list.push(row);
    groups.set(row.condition, list);
  }
  const byVoice: VoiceModeSummary[] = [];
  for (const voice of ["on", "off"] as const) {
    const subset = rows.filter((row) => row.voice === voice && (row.type === "perf" || row.type === "survey"));
    if (subset.length) byVoice.push(summarizeVoiceMode(voice, subset));
  }
  return {
    overall: summarizeCounts("all", counts),
    byCondition: [...groups.entries()].map(([condition, list]) => summarizeCounts(condition, list)),
    byVoice,
  };
}

function fmt(value: number | null, digits = 0): string {
  return value === null ? "-" : value.toFixed(digits);
}

/** 종료 화면에 보여줄 짧은 글 요약 */
export function formatVoiceLogSummary(summary: VoiceLogSummary): string {
  const lines: string[] = [];
  const o = summary.overall;
  lines.push(
    `카운트 ${o.requests}건 · 성공 ${o.success} · 누락 ${o.missing} · 취소 ${o.canceled} · 오류 ${o.errors} · 중복 ${o.duplicates}`,
  );
  lines.push(
    `지연(ms) 평균 ${fmt(o.latency.mean)} · 중앙값 ${fmt(o.latency.median)} · p95 ${fmt(o.latency.p95)} · 최대 ${fmt(o.latency.max)}`,
  );
  for (const mode of summary.byVoice) {
    lines.push(
      `음성 ${mode.voice === "on" ? "켬" : "끔"}: 세트 ${mode.setsCompleted}/${mode.setsStarted} 완료` +
        ` (${mode.completionRate === null ? "-" : Math.round(mode.completionRate * 100)}%)` +
        ` · 세트 시간 ${fmt(mode.setDurationMean === null ? null : mode.setDurationMean / 1000, 1)}±${fmt(mode.setDurationSd === null ? null : mode.setDurationSd / 1000, 1)}초` +
        ` · 시작까지 ${fmt(mode.startWaitMean === null ? null : mode.startWaitMean / 1000, 1)}초` +
        ` · 멈춤 ${fmt(mode.pausesPerSet, 1)}회/세트` +
        ` · 설문 ${mode.surveyN}명 ${fmt(mode.q1Mean, 1)}/${fmt(mode.q2Mean, 1)}/${fmt(mode.q3Mean, 1)}`,
    );
  }
  return lines.join("\n");
}
