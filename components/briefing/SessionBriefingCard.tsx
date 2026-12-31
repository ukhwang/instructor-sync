'use client';

import { useSyncExternalStore } from 'react';
import { motion } from 'motion/react';
import type { Briefing, RiskLevel } from '@/lib/briefing/types';
import { BodyDiscomfortMap, DiscomfortReportChips } from '@/components/discomfort/BodyDiscomfortMap';
import { useBriefingCard } from './useBriefingCard';
import { EASE_OUT, LIST_ITEM_DURATION, LIST_STAGGER, PRESS_SCALE } from '@/lib/motion';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(onChange: () => void): () => void {
  if (!window.matchMedia) return () => {};
  const mq = window.matchMedia(REDUCED_MOTION_QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => Boolean(window.matchMedia?.(REDUCED_MOTION_QUERY).matches),
    () => false,
  );
}

interface SessionBriefingCardProps {
  briefing: Briefing;
  /** dashboard: 오늘 수업 목록용(컴팩트) / detail: 회원 상세 이력용 */
  variant?: 'dashboard' | 'detail';
}

/* 위험도: 괜찮아요(모노톤) · 주의(노랑) · 위험(빨강) */
const RISK_STYLE: Record<RiskLevel, { chip: string; dot: string; bar: string; label: string }> = {
  Safe: {
    chip: 'bg-white text-ink-secondary ring-line',
    dot: 'bg-ink-tertiary',
    bar: 'bg-ink',
    label: '괜찮아요',
  },
  Caution: {
    chip: 'bg-[#FEF3C7] text-[#92400E] ring-[#F59E0B]/40',
    dot: 'bg-[#D97706]',
    bar: 'bg-[#D97706]',
    label: '주의',
  },
  Danger: {
    chip: 'bg-red-50 text-red-700 ring-red-200',
    dot: 'bg-red-600',
    bar: 'bg-red-600',
    label: '위험',
  },
};

function formatDay(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Seoul',
  });
}

function BlockTitle({ children }: { emoji?: string; children: string }) {
  return (
    <h3 className="mb-2 text-[13px] font-semibold tracking-tight text-ink-tertiary">
      {children}
    </h3>
  );
}

export function SessionBriefingCard({
  briefing,
  variant = 'dashboard',
}: SessionBriefingCardProps) {
  const reduceMotion = useReducedMotion();
  const card = useBriefingCard(briefing.mentalCare.opening);
  const risk = RISK_STYLE[briefing.risk];
  const { checkpoint, modification } = briefing;
  const basedOn = formatDay(briefing.basedOnFeedbackAt);
  const hasPlan =
    modification.avoid.length > 0 || modification.mobilityFirst.length > 0;

  const rise = (delay: number) =>
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 10 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: LIST_ITEM_DURATION, delay, ease: EASE_OUT },
        };

  return (
    <motion.article
      {...rise(0)}
      aria-label={`${briefing.memberName} 회원 수업 전 브리핑`}
      className="w-full overflow-hidden rounded-[20px] border border-line bg-white p-4 text-ink"
    >
      {/* 헤더: 이름 + 위험도 뱃지 */}
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-bold tracking-tight">
            {briefing.memberName} 님
          </p>
          <p className="mt-0.5 text-xs text-ink-tertiary">
            {basedOn ? `${basedOn} 숙제 기준` : '최근 숙제 응답 없음'}
            {briefing.source === 'fallback' && (
              <span className="ml-2 rounded-full bg-subtle px-2 py-0.5 text-[11px] text-ink-tertiary">
                샘플 데이터
              </span>
            )}
          </p>
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ring-1 ${risk.chip}`}
        >
          <span className={`h-2 w-2 rounded-full ${risk.dot}`} aria-hidden />
          {risk.label}
        </span>
      </header>
      <p className="mt-2 text-xs leading-relaxed text-ink-tertiary">
        {briefing.riskReasons.join(' · ')}
      </p>

      {/* 1. 체크포인트 */}
      <motion.section {...rise(LIST_STAGGER)} className="mt-4 rounded-2xl bg-subtle p-3.5">
        <BlockTitle>체크포인트</BlockTitle>

        <div className="flex items-baseline justify-between">
          <span className="text-sm text-ink-secondary">숙제 수행</span>
          <span className="text-sm font-semibold">{checkpoint.completionLabel}</span>
        </div>
        {checkpoint.completionRate !== null && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-pressed">
            <motion.div
              className={`h-full w-full origin-left rounded-full ${risk.bar}`}
              initial={reduceMotion ? false : { scaleX: 0 }}
              animate={{ scaleX: checkpoint.completionRate / 100 }}
              transition={{ duration: LIST_ITEM_DURATION, ease: EASE_OUT }}
            />
          </div>
        )}

        {checkpoint.discomfortReport && checkpoint.discomfortReport.entries.length > 0 ? (
          <div className="mt-3 flex items-start gap-3 rounded-xl bg-white p-3 ring-1 ring-line">
            <BodyDiscomfortMap
              mode="thumbnail"
              thumbSize="md"
              entries={checkpoint.discomfortReport.entries}
            />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-xs font-bold text-ink-tertiary">불편 부위 체크</p>
              <DiscomfortReportChips report={checkpoint.discomfortReport} maxChips={4} showExercise />
              {checkpoint.memoSummary && (
                <p className="rounded-lg bg-subtle px-2.5 py-2 text-[13px] leading-relaxed text-ink">
                  “{checkpoint.memoSummary}”
                </p>
              )}
            </div>
          </div>
        ) : (
          <>
            {(checkpoint.painChips.length > 0 || checkpoint.painScore !== null) && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {checkpoint.painChips.map((chip) => (
                  <span
                    key={chip}
                    className="rounded-full bg-white px-3 py-1 text-sm font-medium text-ink ring-1 ring-line"
                  >
                    {chip} 불편
                  </span>
                ))}
                {checkpoint.painScore !== null && (
                  <span className="text-sm text-ink-secondary">
                    통증 <b className="text-ink">{checkpoint.painScore}/10</b>
                  </span>
                )}
              </div>
            )}

            {checkpoint.memoSummary && (
              <p className="mt-3 rounded-xl bg-white px-3 py-2 text-sm leading-relaxed text-ink">
                “{checkpoint.memoSummary}”
              </p>
            )}
          </>
        )}
      </motion.section>

      {/* 2. 수정 계획 */}
      <motion.section {...rise(LIST_STAGGER * 2)} className="mt-3 rounded-2xl bg-subtle p-3.5">
        <BlockTitle>수정 계획 · 제안</BlockTitle>
        {hasPlan && (
          <div className="space-y-2.5 text-sm">
            {modification.avoid.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-semibold text-red-600">오늘 주의</p>
                <ul className="space-y-1 text-ink">
                  {modification.avoid.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
              </div>
            )}
            {modification.mobilityFirst.length > 0 && (
              <div>
                <p className="mb-1 text-xs font-semibold text-ink">먼저 해볼 것</p>
                <ul className="space-y-1 text-ink">
                  {modification.mobilityFirst.map((item) => (
                    <li key={item}>· {item}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
        <p className={`${hasPlan ? 'mt-2.5' : ''} text-xs leading-relaxed text-ink-tertiary`}>
          {modification.note}
        </p>
      </motion.section>

      {/* 3. 멘탈 케어 */}
      <motion.section {...rise(LIST_STAGGER * 3)} className="mt-3 rounded-2xl bg-subtle p-3.5">
        <BlockTitle>첫마디</BlockTitle>

        {card.editing ? (
          <textarea
            value={card.draft}
            onChange={(event) => card.setDraft(event.target.value)}
            rows={variant === 'detail' ? 4 : 3}
            aria-label="오프닝 멘트 수정"
            className="w-full resize-none rounded-xl bg-white p-3 text-[15px] leading-relaxed text-ink outline-none ring-1 ring-line focus:ring-2 focus:ring-ink"
          />
        ) : (
          <p className="text-[17px] font-bold leading-relaxed text-ink">“{card.draft}”</p>
        )}

        <div className="mt-3 grid grid-cols-3 gap-2">
          <motion.button
            type="button"
            whileTap={reduceMotion ? undefined : { scale: PRESS_SCALE }}
            onClick={card.toggleEdit}
            className="min-h-11 rounded-xl bg-white text-sm font-semibold text-ink ring-1 ring-line"
          >
            {card.editing ? '완료' : '수정'}
          </motion.button>
          <motion.button
            type="button"
            whileTap={reduceMotion ? undefined : { scale: PRESS_SCALE }}
            onClick={card.reset}
            disabled={!card.isEdited}
            className="min-h-11 rounded-xl bg-white text-sm font-semibold text-ink-secondary ring-1 ring-line disabled:opacity-40"
          >
            원래대로
          </motion.button>
          <motion.button
            type="button"
            whileTap={reduceMotion ? undefined : { scale: PRESS_SCALE }}
            onClick={card.copy}
            className="min-h-11 rounded-xl bg-ink text-sm font-bold text-white"
          >
            복사
          </motion.button>
        </div>
        <p className="mt-2 h-4 text-xs text-ink-tertiary" role="status" aria-live="polite">
          {card.copied ? '복사했어요' : card.copyFailed ? '복사하지 못했어요. 길게 눌러 복사해 주세요' : ''}
        </p>
      </motion.section>

      <p className="mt-3 text-[11px] leading-relaxed text-ink-tertiary">
        회원 자기 보고를 정리한 참고 정보예요. 의료적 판단이 아니며, 운동 변경은 원장님이 결정해요.
      </p>
    </motion.article>
  );
}
