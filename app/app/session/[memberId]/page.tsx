"use client";

import { useState, useEffect, useCallback, use } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { MemberAvatar } from "@/components/design/MemberAvatar";
import {
  getMemberById,
  getHomeworksForMember,
  addSessionNote,
  getSessionNotesForMember,
  getMemberImportRecords,
} from "@/lib/db";
import { Member, Homework, MemberImportRecord, SessionNote } from "@/lib/types";
import { generateOpeningLine } from "@/lib/template";
import { getSeoulDateTimeString } from "@/lib/token";
import { COPY } from "@/lib/copy";
import { getMemberLoopSummaryAction } from "@/app/actions/loop";
import { BodyDiscomfortMap, DiscomfortReportChips } from "@/components/discomfort/BodyDiscomfortMap";
import { ExercisePicker } from "@/components/exercises/ExercisePicker";
import {
  formatDiscomfortOpeningLine,
  maxDiscomfortSymptom,
  parseDiscomfortReport,
  type DiscomfortReport,
} from "@/lib/discomfort/body-maps";
import {
  parseStructuredSessionNote,
  serializeStructuredSessionNote,
} from "@/lib/session-note";

const BODY_AREAS = ["목/어깨", "등", "허리", "골반", "무릎", "발목", "전신"];
const OBSERVATIONS = [
  "움직임 제한",
  "좌우 차이",
  "안정성 부족",
  "힘 조절 어려움",
  "동작 양호",
];
const PROGRAM_GOALS = [
  "움직임 안정성",
  "가동 범위 향상",
  "좌우 균형",
  "근력 유지",
  "동작 숙련",
];

function ChoiceChips({
  options,
  value,
  onChange,
  disabled = false,
}: {
  options: string[];
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          disabled={disabled}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={`ds-press min-h-12 rounded-full border px-4 py-2 text-[15px] font-semibold transition-colors duration-150 ${
            value === option
              ? "border-ink bg-ink text-white"
              : disabled
              ? "cursor-not-allowed border-line bg-white text-ink-tertiary/60"
              : "border-line bg-white text-ink-secondary hover:border-line-strong"
          }`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

export default function NextSessionAlertPage({
  params,
}: {
  params: Promise<{ memberId: string }>;
}) {
  const resolvedParams = use(params);
  const memberId = resolvedParams.memberId;

  const [member, setMember] = useState<Member | null>(null);
  const [latestHomework, setLatestHomework] = useState<Homework | null>(null);
  const [sessionNotes, setSessionNotes] = useState<SessionNote[]>([]);
  const [importRecords, setImportRecords] = useState<MemberImportRecord[]>([]);
  const [loopSummary, setLoopSummary] = useState<Awaited<ReturnType<typeof getMemberLoopSummaryAction>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // New structured session note
  const [bodyArea, setBodyArea] = useState("");
  const [observation, setObservation] = useState("");
  const [exercise, setExercise] = useState("");
  const [exerciseId, setExerciseId] = useState("");
  const [programGoal, setProgramGoal] = useState("");
  const [optionalMemo, setOptionalMemo] = useState("");
  const [noteLoading, setNoteLoading] = useState(false);
  const [savedExercise, setSavedExercise] = useState("");
  const [savedExerciseId, setSavedExerciseId] = useState("");
  const [savedGoal, setSavedGoal] = useState("");
  const [noteError, setNoteError] = useState("");
  const [copied, setCopied] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [m, hwList, notes, imported] = await Promise.all([
        getMemberById(memberId),
        getHomeworksForMember(memberId),
        getSessionNotesForMember(memberId),
        getMemberImportRecords(memberId),
      ]);
      setMember(m);
      setLatestHomework(hwList.length > 0 ? hwList[0] : null);
      setSessionNotes(notes);
      setImportRecords(imported);
      // 3단계 운동 루프 기록: 새 표가 없는 DB 에서는 supported:false 로 조용히 빠진다.
      void getMemberLoopSummaryAction(memberId)
        .then(setLoopSummary)
        .catch(() => setLoopSummary(null));
    } catch {
      setLoadError("수업 준비 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bodyArea || !observation || !exercise || !programGoal) return;

    setNoteLoading(true);
    setNoteError("");
    try {
      const created = await addSessionNote(
        memberId,
        serializeStructuredSessionNote({
          bodyArea,
          observation,
          exercise,
          goal: programGoal,
          ...(optionalMemo.trim() ? { memo: optionalMemo.trim() } : {}),
        })
      );
      setSessionNotes((prev) => [created, ...prev]);
      setSavedExercise(exercise);
      setSavedExerciseId(exerciseId);
      setSavedGoal(programGoal);
      setBodyArea("");
      setObservation("");
      setExercise("");
      setExerciseId("");
      setProgramGoal("");
      setOptionalMemo("");
    } catch {
      setNoteError("수업 기록을 저장하지 못했습니다. 입력 내용은 유지됩니다. 다시 시도해 주세요.");
    } finally {
      setNoteLoading(false);
    }
  };

  const handleCopyOpening = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div aria-busy="true" className="mx-auto max-w-[720px] space-y-4">
        <div className="h-8 w-48 animate-pulse rounded bg-subtle" />
        <div className="h-40 animate-pulse rounded-[20px] bg-subtle" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-[720px] rounded-[20px] bg-subtle px-5 py-12 text-center">
        <p className="font-semibold text-red-700">{loadError}</p>
        <button type="button" onClick={() => void loadData()} className="ds-btn-ink mt-4 text-sm">다시 시도</button>
      </div>
    );
  }

  if (!member) {
    return (
      <div className="mx-auto max-w-[720px] rounded-[20px] bg-subtle px-5 py-12 text-center">
        <h2 className="text-lg font-bold">회원 정보를 찾을 수 없어요</h2>
        <Link href="/app/members" className="ds-btn-ink mt-4 text-sm">
          회원 목록으로 가기
        </Link>
      </div>
    );
  }

  const latestLoopReport = loopSummary?.workouts.find((w) => w.discomfortReport && w.discomfortReport.entries.length > 0)?.discomfortReport ?? null;
  const latestLogWithReport = (latestHomework?.logs ?? []).reduce<{ report: DiscomfortReport; note: string | null } | null>(
    (acc, log) => {
      if (acc || log.kind !== "pain") return acc;
      const parsed = parseDiscomfortReport(log.payload);
      if (!parsed) return acc;
      const note = typeof log.payload?.note === "string" && log.payload.note.trim() ? log.payload.note.trim() : null;
      return { report: parsed, note };
    },
    null,
  );
  const latestReport: DiscomfortReport | null = latestLoopReport ?? latestLogWithReport?.report ?? null;
  const latestReportNote = latestLogWithReport?.note ?? null;
  const latestTopSymptom = maxDiscomfortSymptom(latestReport);

  const openingLine = latestReport
    ? formatDiscomfortOpeningLine(member.name, latestReport)
    : latestHomework
      ? latestHomework.opening_line ||
        generateOpeningLine(latestHomework.items || [], latestHomework.logs || [])
      : `${member.name}님, 오늘 수업 시작 전 지난주 컨디션부터 먼저 확인해볼게요.`;

  const isPro = true;

  return (
    <div className="mx-auto max-w-[720px] space-y-8">
      <div className="flex items-center justify-between">
        <Link
          href={`/app/members/${member.id}`}
          aria-label={`${member.name}님 상세로`}
          className="ds-press -ml-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-subtle"
        >
          <ChevronLeft className="size-6" aria-hidden />
        </Link>
        <Link
          href={`/app/homework/new?memberId=${member.id}`}
          className="ds-btn-text text-sm"
        >
          + 다음 숙제 작성하기
        </Link>
      </div>

      <header className="flex items-center gap-3">
        <MemberAvatar id={member.id} name={member.name} size="lg" />
        <div className="min-w-0">
          <p className="ds-eyebrow">수업 준비</p>
          <h1 className="truncate text-[24px] font-bold tracking-tight">{member.name}님</h1>
        </div>
      </header>

      {/* 3단계: 지난 수업 이후 운동 줄 · 위험 알림 */}
      {loopSummary && loopSummary.supported && loopSummary.workouts.length > 0 && (
        <section aria-label="지난 수업 이후 기록" className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="ds-section-title">지난 수업 이후 기록</h2>
            {loopSummary.openAlertCount > 0 && (
              <span className="rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
                위험 알림 {loopSummary.openAlertCount}
              </span>
            )}
          </div>
          <ul className="divide-y divide-line rounded-[20px] bg-subtle px-4">
            {loopSummary.workouts.slice(0, 4).map((workout) => {
              const done = workout.items.filter((item) => item.completed).length;
              const pain = workout.items.find((item) => (item.painScore ?? 0) > 0 || item.numbness);
              return (
                <li key={`${workout.performedOn}-${workout.kind}`} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0">
                    <span className="block text-[13px] font-bold tabular-nums">{workout.performedOn.slice(5).replace("-", "/")}</span>
                    <span className="block truncate text-[12px] text-ink-tertiary">
                      {workout.kind === "class" ? "수업" : "집 운동"} · {done}/{workout.items.length}개 완료
                      {pain?.numbness ? " · 찌릿·저림" : pain?.painScore != null ? ` · 불편 ${pain.painScore}점` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 text-[12px] font-semibold text-ink-tertiary">
                    {workout.reviewed ? "확인함" : "확인 전"}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* 불편 부위 체크 / 컨디션 리포트 */}
      {latestReport && latestReport.entries.length > 0 && (
        <section aria-label="컨디션 리포트" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="ds-section-title">컨디션 리포트</h2>
            <span
              className={
                latestTopSymptom === "tingle"
                  ? "rounded-full bg-rose-600 px-2.5 py-1 text-xs font-bold text-white"
                  : latestTopSymptom === "sharp"
                    ? "rounded-full bg-[#FEF3C7] px-2.5 py-1 text-xs font-bold text-[#92400E] ring-1 ring-[#F59E0B]/40"
                    : "rounded-full bg-subtle px-2.5 py-1 text-xs font-bold text-ink-secondary"
              }
            >
              {latestTopSymptom === "tingle"
                ? "중단 권장 · 전문가/병원 확인"
                : latestTopSymptom === "sharp"
                  ? "관절 부하 주의"
                  : "불편 부위 체크"}
            </span>
          </div>
          <div className="ds-card flex items-start gap-4 p-4">
            <BodyDiscomfortMap
              mode="thumbnail"
              thumbSize="lg"
              entries={latestReport.entries}
            />
            <div className="min-w-0 flex-1 space-y-2.5">
              <DiscomfortReportChips report={latestReport} maxChips={6} showExercise />
              {latestReportNote && (
                <p className="rounded-xl bg-subtle px-3 py-2 text-[14px] leading-relaxed text-ink">
                  “{latestReportNote}”
                </p>
              )}
              {latestTopSymptom === "tingle" && (
                <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold leading-relaxed text-rose-700">
                  찌릿·저림 기록이 있어요. 운동 중단 후 전문가/병원 확인을 권장하고 오늘 범위를 조심스럽게 맞춰 주세요.
                </p>
              )}
            </div>
          </div>
        </section>
      )}

      {/* 첫마디 */}
      <section aria-label="수업 준비 메모" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="ds-section-title">오늘 수업 첫마디</h2>
          <span className="text-xs text-ink-tertiary">수업 시작 1분 전 체크</span>
        </div>

        {isPro ? (
          <div className="space-y-3 rounded-[20px] bg-subtle p-5">
            <p className="text-[19px] font-bold leading-relaxed">“{openingLine}”</p>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] text-ink-tertiary">
                회원이 남긴 말과 숙제 결과를 그대로 인용해요.
              </span>
              <button
                type="button"
                onClick={() => handleCopyOpening(openingLine)}
                className="ds-btn-ink shrink-0 text-sm"
              >
                {copied ? "복사했어요" : "첫마디 복사"}
              </button>
            </div>
          </div>
        ) : (
          <div className="relative overflow-hidden rounded-[20px] bg-subtle p-6">
            <div className="select-none opacity-40 blur-sm">
              <p className="text-lg font-bold leading-relaxed">
                “지난주에 글루트 브릿지 3세트 진행하셨고 허리가 뻐근하다고 하셔서
                오늘은 그 부분부터 집중적으로 체크하고 진행할게요.”
              </p>
            </div>
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/60 p-4 text-center">
              <span className="ds-badge mb-2">Pro 플랜 전용</span>
              <p className="text-sm font-semibold">{COPY.SESSION_ALERT.PRO_LOCK_MSG}</p>
            </div>
          </div>
        )}
      </section>

      {/* 회원 기록 요약 */}
      <section aria-label="회원 기록 요약" className="space-y-4">
        <h2 className="ds-section-title">회원 기록 요약</h2>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="ds-card space-y-1 p-4">
            <div className="text-xs text-ink-tertiary">회원 목표</div>
            <div className="text-[15px] font-semibold">{member.end_state || "설정된 목표 없음"}</div>
          </div>
          <div className="ds-card space-y-1 p-4">
            <div className="text-xs text-ink-tertiary">패키지 잔여 횟수</div>
            <div className="text-[15px] font-semibold">
              잔여 {member.package_remaining}회 / 총 {member.package_total}회
              {member.package_remaining <= 4 && (
                <span className="ml-2 text-xs font-bold text-ink">· 재등록 상담</span>
              )}
            </div>
          </div>
        </div>

        {importRecords.length > 0 && (
          <details className="ds-card p-4" open>
            <summary className="cursor-pointer list-none">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                  <div className="text-xs font-semibold text-ink-tertiary">도입 시 가져온 기록</div>
                  <p className="mt-1 text-[15px] font-semibold">
                    {importRecords[0].summary || "요약이 없습니다. 원문을 확인해주세요."}
                  </p>
                </div>
                <span className="text-[11px] text-ink-tertiary">
                  {importRecords[0].recorded_from || importRecords[0].recorded_to
                    ? `${importRecords[0].recorded_from || "날짜 미상"} ~ ${importRecords[0].recorded_to || "날짜 미상"}`
                    : "과거 기록 · 날짜 미상"}
                </span>
              </div>
            </summary>
            <div className="mt-3 border-t border-line pt-3">
              <p className="whitespace-pre-wrap break-words text-sm text-ink-secondary">
                {importRecords[0].raw_text}
              </p>
              {importRecords.length > 1 && (
                <Link href={`/app/members/${member.id}`} className="mt-3 inline-block text-[13px] font-bold underline underline-offset-2">
                  이전 기록 {importRecords.length}건 전체 보기
                </Link>
              )}
            </div>
          </details>
        )}

        <div className="space-y-2">
          <div className="text-[13px] font-semibold text-ink-secondary">직전 숙제와 회원이 남긴 말</div>

          {latestHomework ? (
            <div className="ds-card space-y-3 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs text-ink-tertiary">
                  {getSeoulDateTimeString(latestHomework.created_at)} 숙제
                </span>
                <Link
                  href={`/app/homework/${latestHomework.id}`}
                  className="text-[13px] font-semibold underline underline-offset-2"
                >
                  숙제 원본 보기
                </Link>
              </div>

              <p className="text-[15px] font-semibold">
                <span className="ds-badge mr-1.5">이유</span>
                {latestHomework.why}
              </p>

              {latestHomework.logs && latestHomework.logs.length > 0 ? (
                <ul className="space-y-2 border-t border-line pt-3">
                  {latestHomework.logs.map((log) => {
                    const logReport = log.kind === "pain" ? parseDiscomfortReport(log.payload) : null;
                    return (
                      <li key={log.id} className="space-y-1 rounded-xl bg-subtle px-3.5 py-3">
                        <div className="flex items-center justify-between text-xs text-ink-tertiary">
                          <span className={log.kind === "pain" ? "font-bold text-red-600" : "font-semibold text-ink-secondary"}>
                            {log.kind === "complete"
                              ? "완료"
                              : log.kind === "cant"
                              ? "못 함"
                              : log.kind === "pain"
                              ? logReport
                                ? "불편 부위 체크"
                                : log.payload?.source === "live"
                                  ? `운동 중 불편함${log.payload.pain_level ? ` ${log.payload.pain_level}/10` : ""}`
                                  : "불편 보고"
                              : log.payload?.question
                              ? "회원 질문"
                              : "메모"}
                          </span>
                          <span>{getSeoulDateTimeString(log.created_at)}</span>
                        </div>
                        {logReport && <DiscomfortReportChips report={logReport} maxChips={4} showExercise />}
                        {log.payload?.note && (
                          <p className="text-[15px] font-semibold">“{log.payload.note}”</p>
                        )}
                        {!logReport && log.payload?.pain_area && (
                          <p className="text-[15px] font-semibold text-red-700">
                            불편 부위: “{log.payload.pain_area}”
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-[13px] text-ink-tertiary">회원이 아직 숙제 기록을 제출하지 않았어요.</p>
              )}
            </div>
          ) : (
            <p className="rounded-2xl bg-subtle py-6 text-center text-sm text-ink-tertiary">
              부여된 이전 숙제가 없어요
            </p>
          )}
        </div>
      </section>

      {/* 15초 기록 */}
      <section aria-label="오늘 수업 기록" className="space-y-5 border-t border-line pt-8">
        <div>
          <p className="ds-eyebrow">15초 기록 · 4번의 선택</p>
          <h2 className="mt-1 text-[22px] font-bold tracking-tight">오늘 수업은 어땠나요?</h2>
          <p className="mt-1 text-[13px] text-ink-tertiary">
            네 가지를 순서대로 선택하면 키보드 없이 기록할 수 있어요.
          </p>
        </div>

        <form onSubmit={handleAddNote} className="space-y-6">
          <fieldset className="space-y-2.5">
            <legend className="mb-2.5 text-[15px] font-bold">1. 부위</legend>
            <ChoiceChips options={BODY_AREAS} value={bodyArea} onChange={setBodyArea} />
          </fieldset>

          <fieldset className="space-y-2.5" disabled={!bodyArea}>
            <legend className="mb-2.5 text-[15px] font-bold">2. 관찰 상태</legend>
            <ChoiceChips
              options={OBSERVATIONS}
              value={observation}
              onChange={setObservation}
              disabled={!bodyArea}
            />
          </fieldset>

          <fieldset className="space-y-2.5" disabled={!observation}>
            <legend className="mb-2.5 text-[15px] font-bold">3. 운동 제안</legend>
            <ExercisePicker
              value={exercise}
              onSelect={(selected) => { setExercise(selected.name); setExerciseId(selected.exercise_id); }}
              disabled={!observation}
              label="운동 검색 및 선택"
            />
          </fieldset>

          <fieldset className="space-y-2.5" disabled={!exercise}>
            <legend className="mb-2.5 text-[15px] font-bold">4. 프로그램 목표</legend>
            <ChoiceChips
              options={PROGRAM_GOALS}
              value={programGoal}
              onChange={setProgramGoal}
              disabled={!exercise}
            />
          </fieldset>

          <div>
            <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary" htmlFor="session-note-memo">
              추가 메모 (선택)
            </label>
            <textarea
              id="session-note-memo"
              rows={2}
              value={optionalMemo}
              onChange={(e) => setOptionalMemo(e.target.value)}
              placeholder="필요한 내용만 짧게 남겨주세요."
              className="ds-input resize-none text-[15px]"
            />
          </div>

          <div className="sticky bottom-24 z-10 lg:bottom-6">
            <button
              type="submit"
              disabled={noteLoading || !bodyArea || !observation || !exercise || !programGoal}
              className="ds-btn-primary min-h-14 w-full text-base"
            >
              {noteLoading ? "저장 중..." : "4단계 기록 저장"}
            </button>
          </div>
        </form>

        {noteError && <p role="alert" className="text-sm font-semibold text-red-700">{noteError}</p>}
        {savedExercise && (
          <div className="flex items-center justify-between gap-3 rounded-[20px] bg-subtle p-4" role="status">
            <div>
              <p className="text-[15px] font-bold">수업 기록을 저장했어요</p>
              <p className="mt-0.5 text-[13px] text-ink-tertiary">선택한 운동 · {savedExercise}</p>
            </div>
            <Link
              href={`/app/homework/new?memberId=${encodeURIComponent(member.id)}&exercise=${encodeURIComponent(savedExercise)}&exerciseId=${encodeURIComponent(savedExerciseId)}&goal=${encodeURIComponent(savedGoal)}`}
              className="ds-btn-ink shrink-0 text-sm"
            >
              숙제 만들기
            </Link>
          </div>
        )}

        {sessionNotes.length > 0 && (
          <ul className="divide-y divide-line border-t border-line">
            {sessionNotes.map((n) => {
              const structured = parseStructuredSessionNote(n.note);
              return (
                <li key={n.id} className="py-3.5 text-sm text-ink-secondary">
                  <div className="mb-2 text-xs text-ink-tertiary">{getSeoulDateTimeString(n.created_at)}</div>
                  {structured ? (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        <p><span className="font-bold text-ink">부위</span> · {structured.bodyArea}</p>
                        <p><span className="font-bold text-ink">관찰</span> · {structured.observation}</p>
                        <p><span className="font-bold text-ink">운동</span> · {structured.exercise}</p>
                        <p><span className="font-bold text-ink">목표</span> · {structured.goal}</p>
                      </div>
                      {structured.memo && (
                        <p className="whitespace-pre-wrap border-t border-line pt-2">{structured.memo}</p>
                      )}
                    </div>
                  ) : (
                    <div>
                      <span className="ds-badge mb-1">기존 메모</span>
                      <p className="whitespace-pre-wrap">{n.note}</p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
