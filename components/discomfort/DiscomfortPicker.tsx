"use client";

import { useEffect, useState } from "react";
import { ChevronDown, X } from "lucide-react";

import { Cheki } from "@/components/cheki/Cheki";
import { BodyDiscomfortMap } from "@/components/discomfort/BodyDiscomfortMap";
import {
  BODY_MAP_VIEWS,
  DISCOMFORT_CAUTION_NOTICE,
  DISCOMFORT_STOP_NOTICE,
  DISCOMFORT_SYMPTOMS,
  SYMPTOM_META,
  discomfortEntryKey,
  formatDiscomfortZoneName,
  getBodyZoneSpec,
  type DiscomfortEntry,
  type DiscomfortEntrySource,
  type DiscomfortSymptom,
  type DiscomfortView,
} from "@/lib/discomfort/body-maps";
import { vibrate } from "@/lib/kakao-share";
import { cn } from "@/lib/utils";
import { useChekiStore } from "@/stores/cheki-store";

/* ────────────────────────────────────────────────────────────
 * 회원 5초 완결 '불편 부위 체크' 입력 위젯 (<DiscomfortPicker />)
 *
 * - 운동 중 바텀시트(IssueSheet)와 완료 직후 설문(MemberHomeworkClient)에서 공용
 * - 상위 2개 후면 뷰(허리·골반 / 목·어깨) 각 7구역 + 기타(직접 입력)
 * - 선택된 부위마다 증상 3종(뻐근·뭉침 / 시큰·걸림 / 찌릿·저림) 1탭 태깅
 * - 찌릿·저림(tingle) 탭 즉시:
 *    1) onRedFlag?.() 콜백(음성 코치 즉시 일시정지)
 *    2) 시트/화면 내부 인라인 <Cheki scene="redCard" /> + 중단 및 전문가/병원 확인 권장 배너 노출
 * - 0~10 숫자판은 기본 숨김(5초 완결 방해 금지) + 선택형 접힘 토글 제공
 * ──────────────────────────────────────────────────────────── */

const VIEW_TABS: ReadonlyArray<{ id: DiscomfortView; label: string }> = [
  { id: "back_lumbar_pelvis", label: "허리·골반" },
  { id: "back_neck_shoulder", label: "목·어깨" },
  { id: "other", label: "기타 직접 입력" },
];

const SYMPTOM_CHIP_ACTIVE: Record<DiscomfortSymptom, string> = {
  tight: "border-[#374151] bg-[#374151] text-white",
  sharp: "border-[#D97706] bg-[#FEF3C7] text-[#92400E]",
  tingle: "border-[#DC2626] bg-[#DC2626] text-white",
};

const PAIN_SCORES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export interface DiscomfortPickerContextItem {
  homeworkItemId: string | null;
  exerciseId: string | null;
  exerciseName: string | null;
}

export interface DiscomfortPickerProps {
  entries: DiscomfortEntry[];
  onChange: (next: DiscomfortEntry[]) => void;
  source: DiscomfortEntrySource;
  /** 운동 중 특정 동작에서 열렸을 때 자동 태깅할 동작 정보 */
  contextItem?: DiscomfortPickerContextItem | null;
  /** 운동 중 이미 남긴 기록이 완료 설문에 프리필되었을 때 건수 표시 */
  prefilledLiveCount?: number;
  /** 선택형 0~10 사용자 직접 입력 점수 (null 이면 mapped 자동 점수 사용) */
  userPainScore?: number | null;
  onUserPainScoreChange?: (score: number | null) => void;
  /** 찌릿·저림(레드플래그)이 처음 선택된 순간 호출 (음성 코치 즉시 일시정지 등) */
  onRedFlag?: () => void;
}

export function DiscomfortPicker({
  entries,
  onChange,
  source,
  contextItem = null,
  prefilledLiveCount = 0,
  userPainScore = null,
  onUserPainScoreChange,
  onRedFlag,
}: DiscomfortPickerProps) {
  const [activeView, setActiveView] = useState<DiscomfortView>(() => {
    const first = entries[0];
    return first ? first.view : "back_lumbar_pelvis";
  });
  const [activeZoneId, setActiveZoneId] = useState<string | null>(null);
  const [otherText, setOtherText] = useState<string>(() => {
    const existingOther = entries.find((entry) => entry.view === "other");
    return existingOther?.custom_area ?? "";
  });
  const [otherSymptom, setOtherSymptom] = useState<DiscomfortSymptom>("tight");
  const [showScoreToggle, setShowScoreToggle] = useState<boolean>(userPainScore !== null);

  const hasTingle = entries.some((entry) => entry.symptom === "tingle");
  const hasSharp = !hasTingle && entries.some((entry) => entry.symptom === "sharp");

  useEffect(() => {
    if (hasTingle) {
      onRedFlag?.();
    }
  }, [hasTingle, onRedFlag]);

  const applyScore = (symptom: DiscomfortSymptom, overrideUserScore: number | null = userPainScore) => ({
    score_source: overrideUserScore !== null ? ("user" as const) : ("mapped" as const),
    pain_score: overrideUserScore !== null ? overrideUserScore : SYMPTOM_META[symptom].mappedScore,
  });

  const handleZoneTap = (zoneId: string) => {
    const spec = getBodyZoneSpec(zoneId);
    if (!spec) return;

    const existingIndex = entries.findIndex(
      (entry) =>
        entry.zone_id === zoneId &&
        (source === "survey" || (entry.homework_item_id ?? null) === (contextItem?.homeworkItemId ?? null)),
    );

    if (existingIndex >= 0) {
      const next = entries.filter((_, idx) => idx !== existingIndex);
      onChange(next);
      if (activeZoneId === zoneId) setActiveZoneId(null);
      return;
    }

    if (entries.length === 0) {
      useChekiStore.getState().emit({ type: "painSelected" });
    }

    const nextEntry: DiscomfortEntry = {
      view: spec.view,
      zone_id: spec.id,
      body_part_id: spec.bodyPartId,
      side: spec.side,
      symptom: "tight",
      ...applyScore("tight"),
      custom_area: null,
      homework_item_id: contextItem?.homeworkItemId ?? null,
      exercise_id: contextItem?.exerciseId ?? null,
      exercise_name: contextItem?.exerciseName ?? null,
      source,
    };

    setActiveZoneId(zoneId);
    onChange([...entries, nextEntry].slice(0, 16));
  };

  const handleSymptomSelect = (targetKey: string, symptom: DiscomfortSymptom) => {
    vibrate(10);
    const next = entries.map((entry) => {
      if (discomfortEntryKey(entry) !== targetKey) return entry;
      return {
        ...entry,
        symptom,
        ...applyScore(symptom),
      };
    });
    onChange(next);
  };

  const handleRemoveEntry = (targetKey: string) => {
    vibrate(8);
    onChange(entries.filter((entry) => discomfortEntryKey(entry) !== targetKey));
  };

  const handleCommitOther = (symptomOverride?: DiscomfortSymptom) => {
    const trimmed = otherText.trim().slice(0, 40);
    if (!trimmed) return;
    vibrate(10);
    const symptom = symptomOverride ?? otherSymptom;
    setOtherSymptom(symptom);

    if (entries.length === 0) {
      useChekiStore.getState().emit({ type: "painSelected" });
    }

    const candidate: DiscomfortEntry = {
      view: "other",
      zone_id: "other",
      body_part_id: "other",
      side: null,
      symptom,
      ...applyScore(symptom),
      custom_area: trimmed,
      homework_item_id: contextItem?.homeworkItemId ?? null,
      exercise_id: contextItem?.exerciseId ?? null,
      exercise_name: contextItem?.exerciseName ?? null,
      source,
    };

    const existingIdx = entries.findIndex(
      (entry) =>
        entry.view === "other" &&
        (entry.custom_area === trimmed ||
          (entry.homework_item_id ?? null) === (contextItem?.homeworkItemId ?? null)),
    );
    if (existingIdx >= 0) {
      const next = [...entries];
      next[existingIdx] = candidate;
      onChange(next);
    } else {
      onChange([...entries, candidate].slice(0, 16));
    }
  };

  const handleSelectUserScore = (score: number | null) => {
    vibrate(8);
    onUserPainScoreChange?.(score);
    onChange(
      entries.map((entry) => ({
        ...entry,
        ...applyScore(entry.symptom, score),
      })),
    );
  };

  const countInView = (view: DiscomfortView) => entries.filter((entry) => entry.view === view).length;

  return (
    <div className="space-y-4">
      {prefilledLiveCount > 0 && (
        <div
          role="status"
          className="rounded-2xl border border-[#BFDBFE] bg-[#EEF3FF] px-3.5 py-2.5 text-[13px] font-bold text-[#1D4ED8]"
        >
          운동 중 남긴 불편 기록 {prefilledLiveCount}건이 함께 전달돼요 · 수정하거나 더 고를 수 있어요
        </div>
      )}

      {contextItem?.exerciseName && (
        <p className="text-[13px] font-semibold text-[#4B5563]">
          지금 동작 · <b className="text-[#111111]">{contextItem.exerciseName}</b>
        </p>
      )}

      {/* 뷰 전환 탭: 허리·골반 / 목·어깨 / 기타 */}
      <div role="tablist" aria-label="불편 부위 도면 선택" className="grid grid-cols-3 gap-1 rounded-2xl bg-[#F5F6F8] p-1">
        {VIEW_TABS.map((tab) => {
          const active = activeView === tab.id;
          const count = countInView(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                vibrate(8);
                setActiveView(tab.id);
              }}
              className={cn(
                "flex min-h-11 items-center justify-center gap-1 rounded-xl px-2 text-[13px] font-bold transition-colors",
                active ? "bg-white text-[#111111] ring-1 ring-[#E8EAED]" : "text-[#4B5563]",
              )}
            >
              <span>{tab.label}</span>
              {count > 0 && (
                <span className="inline-flex size-5 items-center justify-center rounded-full bg-[#111111] text-[11px] font-bold tabular-nums text-white">
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* 해부학 후면 도면 2종 또는 기타 직접 입력 */}
      {activeView !== "other" ? (
        <div>
          <BodyDiscomfortMap
            view={activeView}
            entries={entries}
            mode="interactive"
            activeZoneId={activeZoneId}
            onZoneTap={handleZoneTap}
          />
          <p className="mt-1.5 text-center text-xs font-medium text-[#6B7280]">
            {BODY_MAP_VIEWS[activeView].title}에서 불편한 구역을 여러 곳 누를 수 있어요
          </p>
        </div>
      ) : (
        <div className="space-y-3 rounded-[20px] border border-[#E8EAED] bg-[#F5F6F8] p-4">
          <label htmlFor="discomfort-other-input" className="block text-[15px] font-bold text-[#111111]">
            어느 부위가 불편하셨나요?
          </label>
          <input
            id="discomfort-other-input"
            type="text"
            maxLength={40}
            value={otherText}
            onChange={(event) => setOtherText(event.target.value)}
            placeholder="예: 발목 바깥쪽, 무릎 앞쪽, 손목"
            className="min-h-12 w-full rounded-xl border border-[#C9CDD2] bg-white px-3.5 text-[15px] font-semibold text-[#111111] placeholder:font-normal placeholder:text-[#9CA3AF] focus:border-[#111111] focus:outline-none"
          />
          <div>
            <p className="mb-2 text-xs font-bold text-[#4B5563]">느낌을 누르면 바로 담겨요</p>
            <div className="grid grid-cols-3 gap-1.5">
              {DISCOMFORT_SYMPTOMS.map((symptom) => {
                const meta = SYMPTOM_META[symptom];
                const existingOther = entries.find(
                  (entry) => entry.view === "other" && entry.custom_area === otherText.trim(),
                );
                const active = existingOther?.symptom === symptom;
                return (
                  <button
                    key={symptom}
                    type="button"
                    disabled={!otherText.trim()}
                    aria-pressed={active}
                    onClick={() => handleCommitOther(symptom)}
                    className={cn(
                      "min-h-11 rounded-xl border px-2 text-[13px] font-bold transition-transform active:scale-[0.98] disabled:opacity-40",
                      active ? SYMPTOM_CHIP_ACTIVE[symptom] : "border-[#C9CDD2] bg-white text-[#111111]",
                    )}
                  >
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 선택된 부위별 증상 3종 1탭 태깅 목록 */}
      {entries.length > 0 && (
        <section aria-label="선택한 불편 부위와 증상" className="space-y-2">
          <div className="flex items-baseline justify-between">
            <p className="text-[14px] font-bold text-[#111111]">선택한 부위 · 느낌 1탭 선택</p>
            <span className="text-xs font-semibold tabular-nums text-[#6B7280]">{entries.length}곳 선택됨</span>
          </div>
          <ul className="space-y-2">
            {entries.map((entry) => {
              const key = discomfortEntryKey(entry);
              const exerciseLabel = entry.exercise_name?.replace(/\s*\([^)]*\)\s*$/, "").trim();
              return (
                <li key={key} className="rounded-2xl border border-[#E8EAED] bg-white p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[15px] font-bold text-[#111111]">
                        {formatDiscomfortZoneName(entry)}
                      </span>
                      {exerciseLabel && (
                        <span className="ml-2 text-xs font-semibold text-[#6B7280]">· {exerciseLabel}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveEntry(key)}
                      aria-label={`${formatDiscomfortZoneName(entry)} 선택 해제`}
                      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-[#6B7280] hover:bg-[#F5F6F8]"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                  </div>
                  <div
                    className="grid grid-cols-3 gap-1.5"
                    role="radiogroup"
                    aria-label={`${formatDiscomfortZoneName(entry)} 증상 선택`}
                  >
                    {DISCOMFORT_SYMPTOMS.map((symptom) => {
                      const meta = SYMPTOM_META[symptom];
                      const active = entry.symptom === symptom;
                      return (
                        <button
                          key={symptom}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => handleSymptomSelect(key, symptom)}
                          className={cn(
                            "min-h-11 rounded-xl border px-2 text-[13px] font-bold transition-transform active:scale-[0.98]",
                            active ? SYMPTOM_CHIP_ACTIVE[symptom] : "border-[#E8EAED] bg-[#F5F6F8] text-[#374151]",
                          )}
                        >
                          {meta.label}
                        </button>
                      );
                    })}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* 찌릿·저림(레드플래그): 인라인 체키 중단 배너 즉시 노출 */}
      {hasTingle && (
        <div
          role="alert"
          data-testid="discomfort-redflag-banner"
          className="flex items-center gap-3 rounded-2xl bg-rose-600 px-3.5 py-3 text-white"
        >
          <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-white/95">
            <Cheki scene="redCard" scale={2} holdLoops={1} />
          </div>
          <p className="min-w-0 flex-1 text-[14px] font-bold leading-relaxed">
            {DISCOMFORT_STOP_NOTICE}
          </p>
        </div>
      )}

      {/* 시큰·걸림(관절 부하 주의): 노란 주의 안내 */}
      {hasSharp && (
        <p
          role="status"
          data-testid="discomfort-caution-banner"
          className="rounded-2xl bg-[#FEF3C7] px-4 py-3 text-[14px] font-bold leading-relaxed text-[#92400E]"
        >
          {DISCOMFORT_CAUTION_NOTICE}
        </p>
      )}

      {/* 0~10 숫자판 기본 숨김 + 선택형 토글 */}
      {entries.length > 0 && onUserPainScoreChange && (
        <div className="rounded-2xl bg-[#F5F6F8] px-3.5 py-2.5">
          <button
            type="button"
            aria-expanded={showScoreToggle}
            onClick={() => {
              vibrate(8);
              const nextOpen = !showScoreToggle;
              setShowScoreToggle(nextOpen);
              if (!nextOpen && userPainScore !== null) {
                handleSelectUserScore(null);
              }
            }}
            className="flex min-h-11 w-full items-center justify-between text-left text-[13px] font-bold text-[#374151]"
          >
            <span>
              불편 정도 숫자로도 남기기 (선택)
              {userPainScore !== null ? ` · ${userPainScore}/10` : ""}
            </span>
            <ChevronDown
              className={cn("size-4 shrink-0 transition-transform", showScoreToggle && "rotate-180")}
              aria-hidden
            />
          </button>

          {showScoreToggle && (
            <div className="mt-2 pb-1">
              <div className="grid grid-cols-6 gap-1.5">
                {PAIN_SCORES.map((score) => {
                  const active = userPainScore === score;
                  return (
                    <button
                      key={score}
                      type="button"
                      aria-pressed={active}
                      aria-label={`${score}점`}
                      onClick={() => handleSelectUserScore(active ? null : score)}
                      className={cn(
                        "min-h-11 rounded-xl border text-[14px] font-bold tabular-nums transition-transform active:scale-95",
                        active
                          ? "border-[#111111] bg-[#111111] text-white"
                          : "border-[#E8EAED] bg-white text-[#4B5563]",
                      )}
                    >
                      {score}
                    </button>
                  );
                })}
              </div>
              <div className="mt-1 flex justify-between text-xs text-[#6B7280]">
                <span>0 불편 없음</span>
                <span>10 매우 심함</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
