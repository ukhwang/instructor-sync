"use client";

import { useState, useEffect, useCallback, use } from "react";
import { MilestoneReportLinkButton } from "@/components/milestone/MilestoneReportLinkButton";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight, Lock, X } from "lucide-react";
import { MemberAvatar } from "@/components/design/MemberAvatar";
import { BACKDROP_TRANSITION, CARD_SPRING, PAGE_TRANSITION, SHEET_SPRING } from "@/lib/motion";
import {
  getMemberById,
  updateMember,
  getHomeworksForMember,
  getSessionNotesForMember,
  addSessionNote,
  getMemberImportRecords,
  addMemberImportRecord,
} from "@/lib/db";
import {
  Member,
  Homework,
  MemberImportRecord,
  MemberImportSourceType,
  SessionNote,
} from "@/lib/types";
import { getSeoulDateTimeString } from "@/lib/token";
import { MemberProgressPanel } from "@/components/member-progress/MemberProgressPanel";
import { RenewalMetricsPanel } from "@/components/member-progress/RenewalMetricsPanel";
import { getMemberBriefingAction } from "@/app/actions/briefing";
import type { Briefing } from "@/lib/briefing/types";
import { SessionBriefingCard } from "@/components/briefing/SessionBriefingCard";
import { QuickAssignTrigger } from "@/components/homework/QuickAssignTrigger";

type DetailTab = "summary" | "lessons" | "homework" | "records";

const DETAIL_TABS: { id: DetailTab; label: string }[] = [
  { id: "summary", label: "요약" },
  { id: "lessons", label: "수업" },
  { id: "homework", label: "숙제" },
  { id: "records", label: "기록" },
];

const HOMEWORK_STATUS_TEXT: Record<string, string> = {
  draft: "초안",
  sent: "보냄",
  opened: "열어봄",
  logged: "기록 완료",
  revoked: "링크 끔",
};

const IMPORT_SOURCE_LABELS: Record<MemberImportSourceType, string> = {
  direct_entry: "직접 작성",
  existing_note: "기존 메모",
  conversation: "대화 기록",
  other: "기타",
};

export default function MemberDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const resolvedParams = use(params);
  const memberId = resolvedParams.id;
  const reduceMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<DetailTab>("summary");

  const [member, setMember] = useState<Member | null>(null);
  const [briefing, setBriefing] = useState<Briefing | null>(null);
  const [homeworks, setHomeworks] = useState<Homework[]>([]);
  const [sessionNotes, setSessionNotes] = useState<SessionNote[]>([]);
  const [importRecords, setImportRecords] = useState<MemberImportRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Edit Member Modal
  const [isEditing, setIsEditing] = useState(false);
  const [editRemaining, setEditRemaining] = useState(10);
  const [editEndState, setEditEndState] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editError, setEditError] = useState("");

  // New session note
  const [newNote, setNewNote] = useState("");
  const [noteLoading, setNoteLoading] = useState(false);

  // Pre-existing records imported during or after onboarding
  const [showImportForm, setShowImportForm] = useState(false);
  const [importSource, setImportSource] = useState<MemberImportSourceType>("existing_note");
  const [importRawText, setImportRawText] = useState("");
  const [importSummary, setImportSummary] = useState("");
  const [importRecordedFrom, setImportRecordedFrom] = useState("");
  const [importRecordedTo, setImportRecordedTo] = useState("");
  const [importRequestId, setImportRequestId] = useState(() => crypto.randomUUID());
  const [importLoading, setImportLoading] = useState(false);
  const [importError, setImportError] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const [m, hwList, notes, imported, briefingRes] = await Promise.all([
        getMemberById(memberId),
        getHomeworksForMember(memberId),
        getSessionNotesForMember(memberId),
        getMemberImportRecords(memberId),
        getMemberBriefingAction({ memberId }),
      ]);
      setMember(m);
      if (briefingRes.ok) {
        setBriefing(briefingRes.data);
      }
      if (m) {
        setEditRemaining(m.package_remaining);
        setEditEndState(m.end_state);
        setEditPhone(m.phone);
      }
      setHomeworks(hwList);
      setSessionNotes(notes);
      setImportRecords(imported);
    } catch {
      setLoadError("회원 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }, [memberId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUpdateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!member) return;

    setEditError("");
    if (!Number.isInteger(editRemaining) || editRemaining < 0 || editRemaining > member.package_total) {
      setEditError(`잔여 횟수는 0회 이상 ${member.package_total}회 이하여야 합니다.`);
      return;
    }

    const updated = await updateMember(member.id, {
      package_remaining: Number(editRemaining),
      end_state: editEndState.trim(),
      phone: editPhone.trim(),
    });

    if (updated) {
      setMember(updated);
      setIsEditing(false);
    } else {
      setEditError("회원 정보를 저장하지 못했습니다.");
    }
  };

  const handleAddSessionNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNote.trim()) return;

    setNoteLoading(true);
    try {
      const created = await addSessionNote(memberId, newNote.trim());
      setSessionNotes((prev) => [created, ...prev]);
      setNewNote("");
    } finally {
      setNoteLoading(false);
    }
  };

  const handleAddImportRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError("");
    if (!importRawText.trim()) {
      setImportError("옮길 기존 기록 원문을 입력해주세요.");
      return;
    }
    if (importRecordedFrom && importRecordedTo && importRecordedFrom > importRecordedTo) {
      setImportError("기록 시작일은 종료일보다 늦을 수 없습니다.");
      return;
    }

    setImportLoading(true);
    try {
      const created = await addMemberImportRecord(memberId, importRequestId, {
        source_type: importSource,
        raw_text: importRawText.trim(),
        summary: importSummary.trim() || null,
        recorded_from: importRecordedFrom || null,
        recorded_to: importRecordedTo || null,
      });
      setImportRecords((prev) => [created, ...prev]);
      setImportRawText("");
      setImportSummary("");
      setImportRecordedFrom("");
      setImportRecordedTo("");
      setImportRequestId(crypto.randomUUID());
      setShowImportForm(false);
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "기존 기록 저장에 실패했습니다.");
    } finally {
      setImportLoading(false);
    }
  };

  if (loading) {
    return (
      <div aria-busy="true" className="mx-auto max-w-[720px] space-y-6">
        <div className="flex items-center gap-4">
          <span className="size-[72px] animate-pulse rounded-full bg-subtle" />
          <span className="h-6 w-32 animate-pulse rounded bg-subtle" />
        </div>
        <div className="h-48 animate-pulse rounded-[20px] bg-subtle" />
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
        <h2 className="text-lg font-bold">회원을 찾을 수 없어요</h2>
        <Link href="/app/members" className="ds-btn-ink mt-4 text-sm">
          회원 목록으로 돌아가기
        </Link>
      </div>
    );
  }

  const isExpiring = member.package_remaining <= 4;
  // 회원이 운동 중 '아파요'·'질문 있어요'로 바로 보낸 기록 (최신 5개)
  const liveEvents = homeworks
    .flatMap((hw) =>
      (hw.logs ?? [])
        .filter((log) => log.payload?.source === "live" && (log.kind === "pain" || log.payload?.question))
        .map((log) => ({
          id: log.id,
          homeworkId: hw.id,
          kind: log.kind === "pain" ? ("pain" as const) : ("question" as const),
          level: log.payload?.pain_level ?? null,
          areas: log.payload?.pain_areas?.join(", ") ?? log.payload?.pain_area ?? "",
          note: log.payload?.note ?? "",
          createdAt: log.created_at ?? "",
        })),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, 5);
  const usedSessions = Math.max(0, member.package_total - member.package_remaining);
  const refreshHomeworks = () => {
    getHomeworksForMember(member.id).then(setHomeworks);
  };

  return (
    <div className="mx-auto max-w-[720px] space-y-6 pb-24 lg:pb-10">
      {/* 상단: 뒤로 · 수업 준비 */}
      <div className="flex items-center justify-between">
        <Link
          href="/app/members"
          aria-label="회원 목록으로"
          className="ds-press -ml-2 inline-flex size-11 items-center justify-center rounded-full hover:bg-subtle"
        >
          <ChevronLeft className="size-6" aria-hidden />
        </Link>
        <Link href={`/app/session/${member.id}`} className="ds-btn-text text-sm text-ink-secondary">
          수업 준비 열기
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>

      {/* 프로필 머리 (D-3) */}
      <header className="space-y-4">
        <div className="flex items-center gap-4">
          <MemberAvatar id={member.id} name={member.name} size="xl" />
          <div className="min-w-0">
            <h1 className="truncate text-[26px] font-bold tracking-tight">{member.name}님</h1>
            <p className="mt-0.5 text-[15px] text-ink-tertiary">
              PT {usedSessions}/{member.package_total}회 · 잔여 {member.package_remaining}회
            </p>
          </div>
        </div>
        <p className="text-[15px] text-ink-secondary">
          목표 · {member.end_state || "설정된 목표가 없어요"}
        </p>
      </header>

      {/* 탭 */}
      <div role="tablist" aria-label="회원 상세" className="sticky top-0 z-10 -mx-5 flex border-b border-line bg-white px-5 lg:static lg:mx-0 lg:px-0">
        {DETAIL_TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`member-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`member-panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`relative min-h-12 flex-1 text-[15px] transition-colors ${selected ? "font-bold text-ink" : "font-medium text-ink-tertiary"}`}
            >
              {tab.label}
              {selected && (
                <motion.span
                  layoutId="member-tab-indicator"
                  className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-ink"
                  transition={CARD_SPRING}
                />
              )}
            </button>
          );
        })}
      </div>

      <motion.div
        key={activeTab}
        role="tabpanel"
        id={`member-panel-${activeTab}`}
        aria-labelledby={`member-tab-${activeTab}`}
        initial={reduceMotion ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={PAGE_TRANSITION}
        className="space-y-6"
      >
        {activeTab === "summary" && (
          <>
            {briefing ? (
              <section aria-label="수업 전 3초 AI 브리핑" className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="ds-section-title">수업 전 브리핑</h2>
                  <span className="text-xs text-ink-tertiary">최근 숙제 피드백 기반</span>
                </div>
                <SessionBriefingCard briefing={briefing} variant="detail" />
              </section>
            ) : (
              <div className="rounded-[20px] bg-subtle px-5 py-8 text-center text-sm text-ink-tertiary">
                숙제 기록이 쌓이면 수업 전 브리핑이 여기에 떠요
              </div>
            )}

            <RenewalMetricsPanel
              memberId={member.id}
              legacySlot={<MemberProgressPanel memberId={member.id} />}
            />

            {liveEvents.length > 0 && (
              <section aria-label="운동 중 바로 온 기록" className="space-y-2">
                <h2 className="ds-section-title">운동 중 바로 온 기록</h2>
                <ul className="divide-y divide-line rounded-[20px] border border-line">
                  {liveEvents.map((event) => (
                    <li key={event.id}>
                      <Link href={`/app/homework/${event.homeworkId}`} className="ds-press flex items-start gap-3 px-4 py-3">
                        <span
                          className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                            event.kind === "pain" ? "bg-red-50 text-red-700" : "bg-ink text-white"
                          }`}
                        >
                          {event.kind === "pain" ? `통증 ${event.level ?? ""}/10` : "질문"}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-semibold">
                            {event.kind === "pain" ? event.areas || "불편함" : event.note}
                          </span>
                          {event.kind === "pain" && event.note && (
                            <span className="block truncate text-[13px] text-ink-tertiary">{event.note}</span>
                          )}
                          <span className="block text-xs text-ink-tertiary">{getSeoulDateTimeString(event.createdAt)}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {isExpiring && (
              <Link href="/app/renewals" className="ds-card ds-press flex min-h-[72px] items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold">재등록 상담 문장 준비됨</span>
                  <span className="mt-0.5 flex items-center gap-1 text-[13px] text-ink-tertiary">
                    <Lock className="size-3.5" aria-hidden />
                    원장님만 보여요 · 잔여 {member.package_remaining}회
                  </span>
                </span>
                <ChevronRight className="size-5 text-ink-tertiary" aria-hidden />
              </Link>
            )}

            <ul className="divide-y divide-line border-y border-line">
              <li>
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="ds-press flex min-h-14 w-full items-center gap-3 px-1 text-left"
                >
                  <span className="flex-1 text-[15px] font-semibold">회원 정보</span>
                  <span className="text-[13px] text-ink-tertiary">{member.phone} · 잔여 · 목표</span>
                  <ChevronRight className="size-4 text-ink-tertiary" aria-hidden />
                </button>
              </li>
              <li className="flex min-h-14 flex-wrap items-center gap-3 px-1 py-2">
                <span className="flex-1 text-[15px] font-semibold">변화 리포트</span>
                <MilestoneReportLinkButton memberId={member.id} memberName={member.name} />
              </li>
              <li className="flex min-h-14 items-center gap-3 px-1">
                <span className="flex-1 text-[15px] font-semibold">등록일</span>
                <span className="text-[13px] text-ink-tertiary">{getSeoulDateTimeString(member.created_at)}</span>
              </li>
            </ul>
          </>
        )}

        {activeTab === "lessons" && (
          <section aria-labelledby="session-notes-heading" className="space-y-4">
            <div>
              <h2 id="session-notes-heading" className="ds-section-title">수업 메모</h2>
              <p className="mt-0.5 text-[13px] text-ink-tertiary">
                수업 중 발견한 특이사항 및 피드백을 기록합니다.
              </p>
            </div>

            <form onSubmit={handleAddSessionNote} className="space-y-2">
              <textarea
                rows={3}
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="오늘 수업에서 피드백한 내용이나 다음 숙제에 참고할 점을 적어두세요."
                className="ds-input resize-none text-[15px]"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={noteLoading || !newNote.trim()}
                  className="ds-btn-ink text-sm"
                >
                  {noteLoading ? "저장 중..." : "메모 추가"}
                </button>
              </div>
            </form>

            {sessionNotes.length === 0 ? (
              <p className="rounded-2xl bg-subtle py-8 text-center text-sm text-ink-tertiary">
                작성된 수업 메모가 없어요
              </p>
            ) : (
              <ul className="divide-y divide-line">
                {sessionNotes.map((n) => (
                  <li key={n.id} className="space-y-1 py-3.5">
                    <p className="text-xs text-ink-tertiary">{getSeoulDateTimeString(n.created_at)}</p>
                    <p className="whitespace-pre-wrap text-[15px] text-ink">{n.note}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {activeTab === "homework" && (
          <section aria-labelledby="homework-history-heading" className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="homework-history-heading" className="ds-section-title">보낸 숙제</h2>
                <p className="mt-0.5 text-[13px] text-ink-tertiary">회원에게 전달된 숙제와 제출 상태예요.</p>
              </div>
            </div>

            {homeworks.length === 0 ? (
              <p className="rounded-2xl bg-subtle py-8 text-center text-sm text-ink-tertiary">
                아직 보낸 숙제가 없어요
              </p>
            ) : (
              <ul className="space-y-2">
                {homeworks.map((hw) => (
                  <li key={hw.id}>
                    <Link href={`/app/homework/${hw.id}`} className="ds-card ds-press block space-y-2 p-4">
                      <span className="flex items-center justify-between gap-3">
                        <span className="text-xs text-ink-tertiary">{getSeoulDateTimeString(hw.created_at)}</span>
                        <span className={`text-xs ${hw.status === "logged" ? "font-bold text-ink" : "text-ink-tertiary"}`}>
                          {HOMEWORK_STATUS_TEXT[hw.status] ?? "보냄"}
                        </span>
                      </span>
                      <span className="line-clamp-2 block text-[15px] font-semibold">“{hw.why}”</span>
                      {hw.items && hw.items.length > 0 && (
                        <span className="block truncate text-[13px] text-ink-tertiary">
                          {hw.items.map((it) => it.name).join(" · ")}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {activeTab === "records" && (
          <>
            <section aria-labelledby="import-records-heading" className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 id="import-records-heading" className="ds-section-title">도입 시 가져온 기록</h2>
                  <p className="mt-0.5 text-[13px] text-ink-tertiary">
                    원문과 요약이에요. 수업 횟수나 수행률로 계산되지 않아요.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowImportForm((current) => !current)}
                  className="ds-btn-secondary shrink-0 text-sm"
                >
                  {showImportForm ? "입력 닫기" : "+ 기록 추가"}
                </button>
              </div>

              {showImportForm && (
                <form onSubmit={handleAddImportRecord} className="space-y-3 rounded-2xl bg-subtle p-4">
                  {importError && (
                    <div role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-[13px] font-semibold text-red-700">
                      {importError}
                    </div>
                  )}
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">기록 출처</label>
                    <select
                      value={importSource}
                      onChange={(event) => setImportSource(event.target.value as MemberImportSourceType)}
                      className="ds-input bg-white text-[15px]"
                    >
                      {Object.entries(IMPORT_SOURCE_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>{label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">기존 기록 원문 *</label>
                    <textarea
                      required
                      rows={5}
                      maxLength={20000}
                      value={importRawText}
                      onChange={(event) => setImportRawText(event.target.value)}
                      placeholder="해당 회원에게 필요한 기존 기록만 붙여넣으세요."
                      className="ds-input resize-y bg-white text-[15px]"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">다음 수업용 요약 (선택)</label>
                    <textarea
                      rows={2}
                      maxLength={2000}
                      value={importSummary}
                      onChange={(event) => setImportSummary(event.target.value)}
                      className="ds-input resize-y bg-white text-[15px]"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">기록 시작일 (선택)</label>
                      <input type="date" value={importRecordedFrom} onChange={(event) => setImportRecordedFrom(event.target.value)} className="ds-input bg-white text-[15px]" />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">기록 종료일 (선택)</label>
                      <input type="date" value={importRecordedTo} onChange={(event) => setImportRecordedTo(event.target.value)} className="ds-input bg-white text-[15px]" />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button type="submit" disabled={importLoading} className="ds-btn-ink text-sm">
                      {importLoading ? "저장 중..." : "기존 기록 저장"}
                    </button>
                  </div>
                </form>
              )}

              {importRecords.length === 0 ? (
                <p className="rounded-2xl bg-subtle py-8 text-center text-sm text-ink-tertiary">
                  가져온 기존 기록이 없어요. 필요할 때 추가하면 돼요.
                </p>
              ) : (
                <div className="space-y-2">
                  {importRecords.map((record) => (
                    <details key={record.id} className="ds-card p-4">
                      <summary className="cursor-pointer list-none">
                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="ds-badge">{IMPORT_SOURCE_LABELS[record.source_type]}</span>
                              <span className="text-xs text-ink-tertiary">
                                {record.recorded_from || record.recorded_to
                                  ? `${record.recorded_from || "날짜 미상"} ~ ${record.recorded_to || "날짜 미상"}`
                                  : "과거 기록 · 날짜 미상"}
                              </span>
                            </div>
                            <p className="mt-2 text-[15px] font-semibold">
                              {record.summary || "작성된 요약 없음 — 원문을 열어 확인하세요."}
                            </p>
                          </div>
                          <span className="shrink-0 text-[11px] text-ink-tertiary">
                            가져온 시각 {getSeoulDateTimeString(record.imported_at)}
                          </span>
                        </div>
                      </summary>
                      <div className="mt-3 border-t border-line pt-3">
                        <div className="mb-1 text-xs font-semibold text-ink-tertiary">원문</div>
                        <p className="whitespace-pre-wrap break-words text-sm text-ink-secondary">{record.raw_text}</p>
                      </div>
                    </details>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </motion.div>

      {/* 화면의 단 하나 파란 버튼: 숙제 보내기 */}
      <div className="sticky bottom-24 z-20 lg:bottom-6">
        <QuickAssignTrigger
          members={[member]}
          prefilledMember={member}
          buttonLabel="숙제 보내기"
          buttonClassName="ds-btn-primary min-h-14 w-full text-base [&_svg]:hidden"
          onAssigned={refreshHomeworks}
        />
      </div>

      {/* 회원 정보 수정 */}
      {isEditing && (
        <motion.div
          className="ds-overlay"
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={BACKDROP_TRANSITION}
          onClick={(event) => {
            if (event.target === event.currentTarget) setIsEditing(false);
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="member-edit-title"
            className="ds-sheet max-w-md space-y-5"
            initial={reduceMotion ? false : { y: 48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={SHEET_SPRING}
          >
            <div className="flex items-center justify-between">
              <h3 id="member-edit-title" className="text-xl font-bold">회원 정보 수정</h3>
              <button
                type="button"
                onClick={() => setIsEditing(false)}
                aria-label="닫기"
                className="ds-press inline-flex size-10 items-center justify-center rounded-full text-ink-tertiary hover:bg-subtle"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            <form onSubmit={handleUpdateMember} className="space-y-4">
              {editError && (
                <div role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-[13px] font-semibold text-red-700">
                  {editError}
                </div>
              )}
              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">연락처</label>
                <input
                  type="tel"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="ds-input text-[15px]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">현재 잔여 횟수</label>
                <input
                  type="number"
                  min={0}
                  max={member.package_total}
                  step={1}
                  required
                  value={editRemaining}
                  onChange={(e) => setEditRemaining(Number(e.target.value))}
                  className="ds-input text-[15px]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">회원 목표</label>
                <textarea
                  required
                  rows={2}
                  value={editEndState}
                  onChange={(e) => setEditEndState(e.target.value)}
                  className="ds-input resize-none text-[15px]"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button type="button" onClick={() => setIsEditing(false)} className="ds-btn-secondary flex-1 text-[15px]">
                  취소
                </button>
                <button type="submit" className="ds-btn-primary flex-[2] text-[15px]">
                  저장하기
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </div>
  );
}
