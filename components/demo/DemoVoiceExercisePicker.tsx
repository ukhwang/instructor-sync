"use client";

import { Minus, Plus, Search, X } from "lucide-react";
import { useState } from "react";

import { DEMO_PICK_MAX_ITEMS, normalizePickReps, sanitizeDemoPick, type DemoPickItem } from "@/lib/demo-pick";
import { cn } from "@/lib/utils";

import { ExerciseTempoTags } from "./ExerciseTempoTags";

/* ────────────────────────────────────────────────────────────
 * /demo/flow '음성 코칭 바로 체험하기' 칸 안에서 운동을 바로 바꾸는 편집기.
 *
 * 기본 동작 3개를 빠르게 넣거나, 운동 카탈로그(master-db: 재활 + 헬스 DB,
 * free-exercise-db 기반)에서 찾아 넣는다. 세트·횟수(또는 초)를 바로 고친다.
 * 서버나 DB 에는 쓰지 않고, 바뀐 목록을 onChange 로 넘기기만 한다.
 * ──────────────────────────────────────────────────────────── */

/** /h/demo-token 기본 숙제와 같은 동작·양 (기본 실험 링크와 같은 값) */
export const DEMO_VOICE_QUICK_CHOICES: readonly DemoPickItem[] = [
  { name: "버드독", sets: 3, reps: "10회" },
  { name: "글루트 브릿지", sets: 3, reps: "15회" },
  { name: "데드버그", sets: 2, reps: "12회" },
];

interface SearchResult {
  key: string;
  name: string;
  sets: number;
  reps: string;
}

/** "10회" → 11회, "30초" → 35초. 범위를 벗어나면 그대로 둔다. */
export function stepPickReps(reps: string, direction: 1 | -1): string {
  const match = /^(\d+)(회|초)$/.exec(reps);
  if (!match) return reps;
  const unit = match[2];
  const step = unit === "초" ? 5 : 1;
  const next = Number(match[1]) + direction * step;
  return normalizePickReps(`${next}${unit}`) ?? reps;
}

function Stepper({
  label,
  value,
  onMinus,
  onPlus,
}: {
  label: string;
  value: string;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={onMinus}
        aria-label={`${label} 줄이기`}
        className="flex size-9 items-center justify-center rounded-lg bg-subtle text-ink active:scale-95"
      >
        <Minus className="size-4" aria-hidden />
      </button>
      <span className="min-w-[3.25rem] text-center text-sm font-bold text-ink">{value}</span>
      <button
        type="button"
        onClick={onPlus}
        aria-label={`${label} 늘리기`}
        className="flex size-9 items-center justify-center rounded-lg bg-subtle text-ink active:scale-95"
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </div>
  );
}

export function DemoVoiceExercisePicker({
  items,
  onChange,
}: {
  items: readonly DemoPickItem[];
  onChange: (next: DemoPickItem[]) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const full = items.length >= DEMO_PICK_MAX_ITEMS;
  const chosen = new Set(items.map((item) => item.name));

  function commit(next: DemoPickItem[]) {
    onChange(sanitizeDemoPick(next));
  }

  function add(item: DemoPickItem) {
    if (full || chosen.has(item.name)) return;
    commit([...items, item]);
  }

  function update(index: number, patch: Partial<DemoPickItem>) {
    commit(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function remove(index: number) {
    commit(items.filter((_, i) => i !== index));
  }

  async function runSearch(value: string) {
    setQuery(value);
    const text = value.trim();
    if (text.length === 0) {
      setResults([]);
      return;
    }
    setSearching(true);
    try {
      // 서버를 거치지 않고 앱에 들어 있는 운동 카탈로그에서 바로 찾는다.
      const db = await import("@/lib/exercises/master-db");
      const found = db.searchExercises(text.slice(0, 40), { limit: 8 });
      setResults(
        found.map((item) => ({
          key: item.id,
          name: item.rehab?.name ?? item.nameKo,
          sets: item.defaults.sets,
          reps: normalizePickReps(item.defaults.reps) ?? "10회",
        })),
      );
    } finally {
      setSearching(false);
    }
  }

  return (
    <div className="space-y-3" data-testid="demo-voice-exercise-picker">
      {items.length > 0 ? (
        <ul className="space-y-2" aria-label="음성 코치로 할 운동">
          {items.map((item, index) => (
            <li key={item.name} className="rounded-xl border border-[var(--ui-border)] bg-white p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-ink">
                    {index + 1}. {item.name}
                  </p>
                  <ExerciseTempoTags name={item.name} size="xs" />
                </div>
                <button
                  type="button"
                  onClick={() => remove(index)}
                  aria-label={`${item.name} 빼기`}
                  className="flex size-9 shrink-0 items-center justify-center rounded-lg text-ink-tertiary active:scale-95"
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                <Stepper
                  label={`${item.name} 세트`}
                  value={`${item.sets}세트`}
                  onMinus={() => update(index, { sets: Math.max(1, item.sets - 1) })}
                  onPlus={() => update(index, { sets: Math.min(10, item.sets + 1) })}
                />
                <Stepper
                  label={`${item.name} 횟수`}
                  value={item.reps}
                  onMinus={() => update(index, { reps: stepPickReps(item.reps, -1) })}
                  onPlus={() => update(index, { reps: stepPickReps(item.reps, 1) })}
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl bg-subtle px-3 py-2 text-xs text-[var(--ui-text-secondary)]">
          아래에서 운동을 1~{DEMO_PICK_MAX_ITEMS}개 넣어 주세요. 넣는 즉시 위 버튼이 그 운동으로 바뀌어요.
        </p>
      )}

      <div>
        <p className="text-xs font-bold text-ink">기본 동작 넣기</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {DEMO_VOICE_QUICK_CHOICES.map((choice) => {
            const disabled = full || chosen.has(choice.name);
            return (
              <button
                key={choice.name}
                type="button"
                disabled={disabled}
                onClick={() => add(choice)}
                className={cn(
                  "min-h-9 rounded-full border px-3 text-[13px] font-bold",
                  disabled
                    ? "border-[var(--ui-border)] text-ink-tertiary"
                    : "border-ink bg-white text-ink active:scale-95",
                )}
              >
                + {choice.name}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label htmlFor="demo-voice-exercise-search" className="text-xs font-bold text-ink">
          운동 카탈로그에서 찾기
        </label>
        <div className="relative mt-1.5">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-tertiary" aria-hidden />
          <input
            id="demo-voice-exercise-search"
            type="search"
            value={query}
            onChange={(event) => void runSearch(event.target.value)}
            placeholder="예: 플랭크, 스쿼트, 클램쉘"
            className="h-11 w-full rounded-xl border border-[var(--ui-border)] bg-white pl-9 pr-3 text-base text-ink"
          />
        </div>
        {searching ? <p className="mt-1 text-xs text-ink-tertiary">찾는 중…</p> : null}
        {results.length > 0 ? (
          <ul className="mt-2 divide-y divide-[var(--ui-border)] rounded-xl border border-[var(--ui-border)] bg-white">
            {results.map((result) => {
              const disabled = full || chosen.has(result.name);
              return (
                <li key={result.key} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{result.name}</p>
                    <p className="text-[11px] text-ink-tertiary">
                      기본 {result.sets}세트 × {result.reps}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => add({ name: result.name, sets: result.sets, reps: result.reps })}
                    className={cn(
                      "min-h-9 shrink-0 rounded-lg px-3 text-[13px] font-bold",
                      disabled ? "bg-subtle text-ink-tertiary" : "bg-ink text-white active:scale-95",
                    )}
                  >
                    {chosen.has(result.name) ? "넣음" : "넣기"}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {full ? (
          <p className="mt-1 text-xs text-ink-tertiary">운동은 {DEMO_PICK_MAX_ITEMS}개까지 넣을 수 있어요. 바꾸려면 하나를 빼 주세요.</p>
        ) : null}
      </div>
    </div>
  );
}
