"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { ChevronRight, Lock, Plus, Search, X } from "lucide-react";
import { MemberAvatar } from "@/components/design/MemberAvatar";
import { ChekiCoach } from "@/components/cheki/ChekiCoach";
import { memberListCue } from "@/lib/cheki/trainer";
import {
  BACKDROP_TRANSITION,
  SHEET_SPRING,
  listContainerVariants,
  listItemVariants,
} from "@/lib/motion";
import { getMembers, createMember, getCurrentTrainerProfile } from "@/lib/db";
import { billingMessage, subscriptionErrorReason } from "@/lib/billing/types";
import { useMySubscription } from "@/components/billing/useMySubscription";
import {
  Member,
  MemberImportSourceType,
  MemberRegistrationKind,
  Profile,
} from "@/lib/types";

function getErrorMessage(error: unknown) {
  const reason = subscriptionErrorReason(error);
  if (reason) return billingMessage(reason);
  if (error instanceof Error) return error.message;
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  return "회원 등록에 실패했습니다.";
}

export default function MembersPage() {
  const reduceMotion = useReducedMotion();
  const subscription = useMySubscription();
  const [members, setMembers] = useState<Member[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Member onboarding form state
  const [memberKind, setMemberKind] = useState<MemberRegistrationKind>("new");
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [packageTotal, setPackageTotal] = useState(10);
  const [packageRemaining, setPackageRemaining] = useState(10);
  const [packageExpiresOn, setPackageExpiresOn] = useState("");
  const [endState, setEndState] = useState("");
  const [importSource, setImportSource] = useState<MemberImportSourceType>("existing_note");
  const [importRawText, setImportRawText] = useState("");
  const [importSummary, setImportSummary] = useState("");
  const [importRecordedFrom, setImportRecordedFrom] = useState("");
  const [importRecordedTo, setImportRecordedTo] = useState("");
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);

  // 구독 정보가 없는 DB(결제 마이그레이션 적용 전)에서는 예전 5명 제한을 쓴다. 최종 판정은 DB 가 한다.
  const blockedReason = subscription
    ? !subscription.entitled
      ? "subscription_expired"
      : members.length >= subscription.member_limit
        ? "member_limit_reached"
        : null
    : subscription === null && !profile?.is_pro && members.length >= 5
      ? "member_limit_reached"
      : null;

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setErrorMsg("");
    try {
      const [membersData, profileData] = await Promise.all([
        getMembers(),
        getCurrentTrainerProfile(),
      ]);
      setMembers(membersData);
      setProfile(profileData);
    } catch {
      setErrorMsg("회원 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  };

  const handleCreateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (blockedReason) {
      setErrorMsg(billingMessage(blockedReason));
      return;
    }

    if (!name.trim() || !phone.trim() || !endState.trim()) {
      setErrorMsg("이름, 연락처, 회원 목표는 필수 입력입니다.");
      return;
    }

    if (!Number.isInteger(packageTotal) || packageTotal < 1) {
      setErrorMsg("등록 횟수는 1회 이상의 정수로 입력해주세요.");
      return;
    }

    if (
      memberKind === "existing" &&
      (!Number.isInteger(packageRemaining) ||
        packageRemaining < 0 ||
        packageRemaining > packageTotal)
    ) {
      setErrorMsg("현재 잔여 횟수는 0회 이상, 등록 횟수 이하여야 합니다.");
      return;
    }

    if (importRecordedFrom && importRecordedTo && importRecordedFrom > importRecordedTo) {
      setErrorMsg("기존 기록의 시작일은 종료일보다 늦을 수 없습니다.");
      return;
    }

    if (possibleDuplicates.length > 0 && !duplicateConfirmed) {
      setErrorMsg("기존 회원 후보를 확인하고 다른 회원인지 체크해주세요.");
      return;
    }

    setIsSubmitting(true);
    try {
      const newMember = await createMember({
        request_id: requestId,
        member_kind: memberKind,
        name: name.trim(),
        phone: phone.trim(),
        package_total: Number(packageTotal),
        package_remaining: memberKind === "existing" ? Number(packageRemaining) : null,
        package_expires_on: packageExpiresOn || null,
        end_state: endState.trim(),
        import_record: importRawText.trim()
          ? {
              source_type: importSource,
              raw_text: importRawText.trim(),
              summary: importSummary.trim() || null,
              recorded_from: importRecordedFrom || null,
              recorded_to: importRecordedTo || null,
            }
          : null,
      });

      setMembers((prev) => [newMember, ...prev]);
      setShowAddModal(false);
      setMemberKind("new");
      setRequestId(crypto.randomUUID());
      setName("");
      setPhone("");
      setPackageTotal(10);
      setPackageRemaining(10);
      setPackageExpiresOn("");
      setEndState("");
      setImportSource("existing_note");
      setImportRawText("");
      setImportSummary("");
      setImportRecordedFrom("");
      setImportRecordedTo("");
      setDuplicateConfirmed(false);
    } catch (error) {
      setErrorMsg(getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredMembers = members.filter(
    (m) =>
      m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      m.phone.includes(searchTerm) ||
      m.end_state.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const renewalMembers = members.filter((member) => member.package_remaining <= 4);
  // 체키(AI 부원장) — 재등록 안내 배너 옆에서 잔여 회차 적은 회원을 짚어 준다.
  const chekiCue = memberListCue({ memberCount: members.length, renewalCount: renewalMembers.length });
  const normalizedPhone = phone.replace(/\D/g, "");
  const possibleDuplicates = members.filter((member) => {
    const samePhone = normalizedPhone.length >= 8 && member.phone.replace(/\D/g, "") === normalizedPhone;
    const sameName = name.trim().length >= 2 && member.name.trim() === name.trim();
    return samePhone || sameName;
  });

  return (
    <div className="mx-auto max-w-[720px] space-y-6">
      {/* D-2 · 회원 */}
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-[28px] font-bold tracking-tight">회원</h1>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="ds-btn-text text-[15px]"
        >
          <Plus className="size-5" strokeWidth={2} aria-hidden />
          회원 등록
        </button>
      </header>

      <label className="relative block">
        <span className="sr-only">회원 검색</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-[18px] -translate-y-1/2 text-ink-tertiary" aria-hidden />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="이름 · 전화번호 · 목표로 찾기"
          className="ds-input pl-10 text-[15px]"
        />
      </label>

      {/* 재등록 상담: 원장님만 보는 요약 카드 */}
      {!loading && !errorMsg && <ChekiCoach cue={chekiCue} className="mb-3" />}
      {renewalMembers.length > 0 && (
        <Link href="/app/renewals" className="ds-press flex min-h-[72px] items-center gap-3 rounded-[20px] bg-subtle px-4 py-3">
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold">재등록 상담 {renewalMembers.length}명</span>
            <span className="mt-0.5 flex items-center gap-1 text-[13px] text-ink-tertiary">
              <Lock className="size-3.5" aria-hidden />
              원장님만 보여요
            </span>
          </span>
          <span className="flex -space-x-2">
            {renewalMembers.slice(0, 3).map((member) => (
              <span key={member.id} className="rounded-full ring-2 ring-subtle">
                <MemberAvatar id={member.id} name={member.name} size="sm" />
              </span>
            ))}
          </span>
          <ChevronRight className="size-5 shrink-0 text-ink-tertiary" aria-hidden />
        </Link>
      )}

      {blockedReason && !loading && (
        <div className="rounded-2xl border border-line px-4 py-3 text-sm">
          <p className="font-semibold">{billingMessage(blockedReason)}</p>
          {subscription && (
            <Link href="/app/billing" className="inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4">
              요금제 보기
            </Link>
          )}
        </div>
      )}

      {errorMsg && !showAddModal && !loading && members.length === 0 && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => void loadData()} className="ds-btn-text min-h-0 text-red-700">
            다시 시도
          </button>
        </div>
      )}

      {loading ? (
        <ul aria-busy="true" className="space-y-1">
          {[0, 1, 2, 3].map((key) => (
            <li key={key} className="flex min-h-[72px] items-center gap-3">
              <span className="size-11 animate-pulse rounded-full bg-subtle" />
              <span className="h-4 w-40 animate-pulse rounded bg-subtle" />
            </li>
          ))}
        </ul>
      ) : filteredMembers.length === 0 ? (
        <div className="rounded-[20px] bg-subtle px-5 py-12 text-center">
          <p className="text-[15px] font-semibold">
            {searchTerm ? "찾는 회원이 없어요" : "아직 등록된 회원이 없어요"}
          </p>
          {!searchTerm && (
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="ds-btn-primary mt-4 text-[15px]"
            >
              첫 회원 등록하기
            </button>
          )}
        </div>
      ) : (
        <section aria-label="전체 회원" className="space-y-1">
          <h2 className="ds-eyebrow">전체 {filteredMembers.length}명</h2>
          <motion.ul
            variants={listContainerVariants}
            initial={reduceMotion ? false : "hidden"}
            animate="show"
            className="divide-y divide-line"
          >
            {filteredMembers.map((member) => {
              const isExpiring = member.package_remaining <= 4;
              return (
                <motion.li key={member.id} variants={listItemVariants} className="flex items-center gap-3 py-2">
                  <Link href={`/app/members/${member.id}`} className="ds-press flex min-h-14 min-w-0 flex-1 items-center gap-3">
                    <MemberAvatar id={member.id} name={member.name} size="md" />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[16px] font-bold">{member.name}님</span>
                        {isExpiring && <span className="ds-badge shrink-0">재등록 상담</span>}
                      </span>
                      <span className="block truncate text-[13px] text-ink-tertiary">
                        {member.end_state || "목표 미설정"} · {member.phone}
                      </span>
                    </span>
                    <span className={`shrink-0 text-[13px] ${isExpiring ? "font-bold text-ink" : "text-ink-tertiary"}`}>
                      잔여 {member.package_remaining}회
                    </span>
                  </Link>
                  <div className="hidden shrink-0 items-center gap-1 md:flex">
                    <Link href={`/app/session/${member.id}`} className="ds-btn-text text-[13px] text-ink-secondary">
                      수업 준비
                    </Link>
                    <Link href={`/app/homework/new?memberId=${member.id}`} className="ds-btn-text text-[13px]">
                      숙제 보내기
                    </Link>
                  </div>
                </motion.li>
              );
            })}
          </motion.ul>
        </section>
      )}

      {/* D-10 · 회원 등록 (모바일 바텀시트 / PC 가운데 카드) */}
      {showAddModal && (
        <motion.div
          className="ds-overlay"
          initial={reduceMotion ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={BACKDROP_TRANSITION}
          onClick={(event) => {
            if (event.target === event.currentTarget) setShowAddModal(false);
          }}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="member-create-title"
            className="ds-sheet max-w-lg space-y-5"
            initial={reduceMotion ? false : { y: 48, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={SHEET_SPRING}
          >
            <div className="flex items-center justify-between">
              <h3 id="member-create-title" className="text-xl font-bold">회원 등록</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="닫기"
                className="ds-press inline-flex size-10 items-center justify-center rounded-full text-ink-tertiary hover:bg-subtle"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>

            {errorMsg && (
              <div role="alert" className="rounded-xl bg-red-50 px-3.5 py-3 text-[13px] font-semibold text-red-700">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleCreateMember} className="space-y-5">
              <fieldset className="space-y-2">
                <legend className="mb-2 block text-[13px] font-semibold text-ink-secondary">
                  등록 유형
                </legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={memberKind === "new"}
                    onClick={() => {
                      setMemberKind("new");
                      setDuplicateConfirmed(false);
                    }}
                    className={`ds-press min-h-20 rounded-2xl border p-3.5 text-left ${
                      memberKind === "new" ? "border-ink border-2 bg-white" : "border-line bg-white"
                    }`}
                  >
                    <span className="block text-[15px] font-bold">신규 수강 회원</span>
                    <span className="mt-1 block text-xs text-ink-tertiary">
                      등록 횟수만 입력하면 잔여 횟수도 같게 시작합니다.
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={memberKind === "existing"}
                    onClick={() => {
                      setMemberKind("existing");
                      setDuplicateConfirmed(false);
                    }}
                    className={`ds-press min-h-20 rounded-2xl border p-3.5 text-left ${
                      memberKind === "existing" ? "border-ink border-2 bg-white" : "border-line bg-white"
                    }`}
                  >
                    <span className="block text-[15px] font-bold">기존 수강 회원 옮기기</span>
                    <span className="mt-1 block text-xs text-ink-tertiary">
                      현재 잔여 횟수와 기존 기록을 함께 가져옵니다.
                    </span>
                  </button>
                </div>
              </fieldset>

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">
                  회원 이름 *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="예: 김민수"
                  className="ds-input text-[15px]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">
                  연락처 (휴대폰) *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="010-0000-0000"
                  className="ds-input text-[15px]"
                />
              </div>

              {possibleDuplicates.length > 0 && (
                <div className="space-y-2 rounded-2xl border border-line-strong p-3.5">
                  <p className="text-[13px] font-bold">이미 등록된 회원 후보가 있어요</p>
                  <div className="space-y-1">
                    {possibleDuplicates.map((candidate) => (
                      <Link
                        key={candidate.id}
                        href={`/app/members/${candidate.id}`}
                        className="block text-[13px] font-semibold underline underline-offset-2"
                      >
                        {candidate.name} · {candidate.phone} 확인하기
                      </Link>
                    ))}
                  </div>
                  <label className="flex items-start gap-2 text-[13px] text-ink-secondary">
                    <input
                      type="checkbox"
                      checked={duplicateConfirmed}
                      onChange={(event) => setDuplicateConfirmed(event.target.checked)}
                      className="mt-0.5 size-4 accent-[#111111]"
                    />
                    후보와 다른 사람임을 확인했습니다. 자동 병합하거나 패키지를 추가하지 않습니다.
                  </label>
                </div>
              )}

              <div className={`grid gap-3 ${memberKind === "existing" ? "grid-cols-2" : "grid-cols-1"}`}>
                <div>
                  <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">
                    {memberKind === "new" ? "등록 횟수" : "현재 이용권 등록 횟수"}
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={packageTotal}
                    onChange={(e) => setPackageTotal(Number(e.target.value))}
                    className="ds-input text-[15px]"
                  />
                </div>
                {memberKind === "existing" && (
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">
                      현재 잔여 횟수
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={packageTotal}
                      step={1}
                      required
                      value={packageRemaining}
                      onChange={(e) => setPackageRemaining(Number(e.target.value))}
                      className="ds-input text-[15px]"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">
                  패키지 만료일 (선택)
                </label>
                <input
                  type="date"
                  value={packageExpiresOn}
                  onChange={(e) => setPackageExpiresOn(e.target.value)}
                  className="ds-input text-[15px]"
                />
              </div>

              {memberKind === "existing" && (
                <div className="space-y-3 rounded-2xl bg-subtle p-4">
                  <div>
                    <h4 className="text-[15px] font-bold">기존 기록 옮기기 <span className="font-medium text-ink-tertiary">(선택)</span></h4>
                    <p className="mt-1 text-xs text-ink-tertiary">
                      원문을 그대로 보관합니다. 수업 기록이나 수행률로 계산되지 않습니다.
                    </p>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">기록 출처</label>
                    <select
                      value={importSource}
                      onChange={(event) => setImportSource(event.target.value as MemberImportSourceType)}
                      className="ds-input bg-white text-[15px]"
                    >
                      <option value="existing_note">기존 메모</option>
                      <option value="conversation">대화 기록</option>
                      <option value="direct_entry">직접 작성</option>
                      <option value="other">기타</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">기존 기록 원문</label>
                    <textarea
                      rows={5}
                      maxLength={20000}
                      value={importRawText}
                      onChange={(event) => setImportRawText(event.target.value)}
                      placeholder="카카오톡, 메모장, 노션 등의 필요한 기록만 붙여넣으세요."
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
                      placeholder="최근 운동, 주의점, 다음에 확인할 내용을 짧게 적어주세요."
                      className="ds-input resize-y bg-white text-[15px]"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">기록 시작일 (선택)</label>
                      <input
                        type="date"
                        value={importRecordedFrom}
                        onChange={(event) => setImportRecordedFrom(event.target.value)}
                        className="ds-input bg-white text-[15px]"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">기록 종료일 (선택)</label>
                      <input
                        type="date"
                        value={importRecordedTo}
                        onChange={(event) => setImportRecordedTo(event.target.value)}
                        className="ds-input bg-white text-[15px]"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-[13px] font-semibold text-ink-secondary">
                  회원 목표 한 줄 *
                </label>
                <p className="mb-1.5 text-xs text-ink-tertiary">
                  이 패키지가 끝날 때 회원이 도달할 구체적인 몸의 상태를 씁니다.
                </p>
                <input
                  type="text"
                  required
                  value={endState}
                  onChange={(e) => setEndState(e.target.value)}
                  placeholder="예: 허리 통증 없이 데드리프트 80kg 자율 수행"
                  className="ds-input text-[15px]"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="ds-btn-secondary flex-1 text-[15px]"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="ds-btn-primary flex-[2] text-[15px]"
                >
                  {isSubmitting ? "저장 중..." : "회원 등록 완료"}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </div>
  );
}
