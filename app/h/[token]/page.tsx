import { Metadata } from "next";
import { cookies } from "next/headers";
import { ConsentScreen } from "@/components/member/ConsentScreen";
import { getMemberConsent, isPublicDemoToken, openHomeworkForMember } from "@/lib/db-server";
import { getMemberLoop } from "@/lib/loop-server";
import type { MemberLoop } from "@/lib/loop-types";
import { HOMEWORK_PASS_COOKIE } from "@/lib/member-link-schemas";
import { MemberHomeworkContainer } from "./MemberHomeworkContainer";
import { TEMPO_TIER_SECONDS } from "@/lib/exercises/demo-exercise-meta";
import type { Homework, HomeworkItem } from "@/lib/types";
import { COPY } from "@/lib/copy";
import {
  getHomeworkExerciseMedia,
  getExerciseMedia,
  getHomeworkExerciseDescription,
  getExerciseCoachingTags,
} from "@/lib/exercise-media";
import { resolveCoachingCues } from "@/lib/voice-coach/coaching-cues";
import { parseRepsAmount } from "@/lib/homework-amount";
import { demoPickHomeworkId, parseDemoPick } from "@/lib/demo-pick";
import { resolveDemoPicks, type ResolvedDemoPick } from "@/lib/exercises/demo-pick-catalog";

export const metadata: Metadata = {
  title: "운동숙제 — 회원 기록",
  robots: {
    index: false,
    follow: false,
  },
};

export const dynamic = "force-dynamic";

/** 데모 토큰용 루프 정보 — 실제 DB를 쓰지 않고 화면 시연에 필요한 값만 만든다. */
function buildDemoLoop(): MemberLoop {
  const tomorrow = new Date(Date.now() + 5 * 60 * 60 * 1000);
  const yesterday = new Date(Date.now() + 9 * 60 * 60 * 1000 - 86_400_000).toISOString().slice(0, 10);
  return {
    plan: { id: "demo-hw-1", planState: "active", endsOn: null, items: [] },
    nextLesson: { id: "demo-lesson-1", startsAt: tomorrow.toISOString(), precheck: null },
    trainerComment: {
      text: "지난번에 허리가 뻐근하다고 하셔서 오늘은 골반을 말아올리는 범위만 가볍게 봤어요. 통증 없는 범위에서 천천히 해주세요.",
      at: new Date(Date.now() - 86_400_000).toISOString(),
      performedOn: yesterday,
    },
    recent: [],
  };
}

export default async function MemberHomeworkPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ name?: string | string[]; pick?: string | string[] }>;
}) {
  const resolvedParams = await params;
  const token = resolvedParams.token;
  const query = await searchParams;

  // 공개 데모 토큰(정확히 일치)은 DB 없이 샘플을 돌려주고 번호 확인을 건너뛴다.
  // 그 외 토큰은 DB 판정(만료·회수·휴대폰 뒷자리 확인증)만 신뢰한다.
  const pass = (await cookies()).get(HOMEWORK_PASS_COOKIE)?.value ?? null;
  const opened = await openHomeworkForMember(token, pass);

  if (opened.kind === "phone_check_required") {
    return <MemberHomeworkContainer kind="phone_check" token={token} memberName={opened.memberName} />;
  }

  // 동의가 필요하면 숙제 화면을 그리기 전에 먼저 받는다.
  if (opened.kind === "open" && opened.result.success && opened.phoneCheck === "passed") {
    const consent = await getMemberConsent(token, pass);
    if (consent === "required") {
      return <ConsentScreen token={token} memberName={opened.result.member?.name ?? "회원"} />;
    }
  }

  const result = opened.kind === "open" ? opened.result : { success: false as const, reason: opened.reason };
  const progress = opened.kind === "open" ? opened.progress : null;

  // 체험 모드에서 숙제를 낸 회원 이름을 이어 준다. 데모 토큰에서만, 표시 이름만 바꾼다.
  const requestedName = typeof query.name === "string" ? query.name.trim() : "";
  const demoName = isPublicDemoToken(token) && /^[가-힣A-Za-z]{1,10}$/.test(requestedName) ? requestedName : null;

  if (!result.success) {
    let title: string = COPY.MEMBER.NOT_FOUND_TITLE;
    let desc: string = COPY.MEMBER.NOT_FOUND_DESC;

    if (result.reason === "revoked") {
      title = COPY.MEMBER.REVOKED_TITLE;
      desc = COPY.MEMBER.REVOKED_DESC;
    } else if (result.reason === "expired") {
      title = COPY.MEMBER.EXPIRED_TITLE;
      desc = COPY.MEMBER.EXPIRED_DESC;
    } else if (result.reason === "unavailable") {
      title = "잠시 연결이 원활하지 않습니다";
      desc = "기록은 아직 제출되지 않았습니다. 잠시 후 이 링크를 다시 열어주세요.";
    }

    return (
      <div className="flex min-h-dvh flex-col items-center justify-center bg-white px-6 text-ink">
        <div className="w-full max-w-sm space-y-3 text-center">
          <p className="text-sm font-bold text-ink-tertiary">{COPY.BRAND_NAME}</p>
          <h1 className="text-[26px] font-bold leading-snug tracking-tight">{title}</h1>
          <p className="text-[15px] leading-relaxed text-ink-secondary">{desc}</p>
        </div>
      </div>
    );
  }

  // 데모 토큰에서 받은 이름이 있으면 그것을, 아니면 DB가 준 이름을 쓴다 (표시 전용).
  const displayName = demoName ?? result.member?.name ?? "회원";

  // 3단계: 다음 수업 사전 체크·동작 매핑·원장 한마디.
  // 새 RPC(20261209030000)가 없는 DB와 데모 토큰에서는 이 영역만 빠지고 기존 화면은 그대로 돈다.
  const loopResult = isPublicDemoToken(token) ? null : await getMemberLoop(token, pass);
  const loop: MemberLoop | null = isPublicDemoToken(token)
    ? buildDemoLoop()
    : loopResult && loopResult.ok
      ? loopResult.data
      : null;

  // 체험 모드: 원장이 고른 운동(?pick=…)이 카탈로그에 있으면 그 운동·세트·횟수로 숙제를 바꾼다.
  // pick 이 없거나 하나도 못 찾으면 기본 데모 숙제를 그대로 쓴다(음성 켬·끔 실험 링크 불변).
  const pickRaw = typeof query.pick === "string" ? query.pick : null;
  const pickItems = isPublicDemoToken(token) ? parseDemoPick(pickRaw) : [];
  const picked: ResolvedDemoPick[] = pickItems.length > 0 ? resolveDemoPicks(pickItems) : [];
  const pickHomeworkId = picked.length > 0 ? demoPickHomeworkId(picked) : null;
  const sourceItems: NonNullable<typeof result.items> = pickHomeworkId
    ? picked.map((pick, idx) => ({
        id: `${pickHomeworkId}-item-${idx + 1}`,
        homework_id: pickHomeworkId,
        order_index: idx + 1,
        name: pick.name,
        cue: pick.cue,
        target_sets: pick.sets,
        target_reps: pick.reps,
        rest_seconds: pick.restSec,
        // 템포 티어가 없는 카탈로그 동작은 보통 템포(4초)로 돈다.
        seconds_per_rep: pick.secondsPerRep ?? TEMPO_TIER_SECONDS.normal,
        created_at: new Date().toISOString(),
      }))
    : result.items || [];

  const items: HomeworkItem[] = sourceItems.map((it, idx) => {
    const name = it.name ?? "운동";
    const source = { name, cue: it.cue ?? null, exercise_snapshot: it.exercise_snapshot ?? null };
    const media = getHomeworkExerciseMedia(source) || getExerciseMedia(name);
    // 고른 운동은 카탈로그 GIF 를 우선 쓴다.
    const pickedMedia = pickHomeworkId ? picked[idx] : null;
    // GIF 는 <img> 로 재생되므로 "image" 로 분류한다.
    const mediaUrl = media?.video || media?.animatedFallback || pickedMedia?.gifUrl || media?.poster || pickedMedia?.posterUrl || null;
    const mediaType: HomeworkItem["mediaType"] = media?.video ? "video" : mediaUrl ? "image" : null;
    // 원장이 저장한 한 문장(target_reps)과 DB 코치 필드를 같은 해석으로 맞춘다.
    // (예전에는 hold 운동도 parseInt 로 '30회'가 될 수 있었다)
    const amount = parseRepsAmount(it.target_reps);
    const effortKind = it.effort_kind ?? amount.kind;

    return {
      id: it.id || `item-${idx + 1}`,
      homeworkId: pickHomeworkId ?? result.homework!.id,
      order: it.order_index ?? idx + 1,
      exerciseName: name,
      sets: it.target_sets ?? 3,
      reps: effortKind === "hold" ? null : (it.reps ?? amount.value),
      durationSec: effortKind === "hold" ? (it.hold_seconds ?? amount.value) : null,
      restSec: it.rest_seconds ?? 30,
      cue: it.cue || getHomeworkExerciseDescription(source) || "정확한 자세와 호흡에 집중하세요",
      exerciseId: it.exerciseId ?? (it as { exercise_id?: string | null }).exercise_id ?? null,
      // 음성 코치: 원장님 코칭 태그(cue에 이어 붙음) → 운동 DB 기본 코칭 태그 순서
      coachingCues: resolveCoachingCues(it.cue, getExerciseCoachingTags(name)),
      target_reps: it.target_reps ?? undefined,
      effort_kind: effortKind,
      hold_seconds: it.hold_seconds ?? (effortKind === "hold" ? amount.value : null),
      seconds_per_rep: it.seconds_per_rep ?? undefined,
      per_side: it.per_side ?? false,
      mediaUrl,
      mediaType,
      posterUrl: media?.poster || pickedMedia?.posterUrl || null,
    };
  });

  const homeworkData: Homework = {
    id: pickHomeworkId ?? result.homework!.id,
    memberId: result.member?.id || "demo-member",
    title: `${displayName} 님의 맞춤 운동숙제`,
    why: result.homework!.why || "오늘 수업의 효과를 극대화하기 위한 숙제입니다.",
    token: result.homework!.token || token,
    status: result.homework!.status || "sent",
    items,
    assignedAt: result.homework!.created_at,
    dueAt: result.homework!.token_expires_at,
    member: {
      id: result.member?.id || "demo-member",
      name: displayName,
      phoneLast4: "0000",
      ptSessionCount: 1,
      nextSessionAt: null,
      avatarUrl: null,
    },
  };

  return (
    <MemberHomeworkContainer
      kind="open"
      homework={homeworkData}
      member={{
        id: result.member?.id || "demo-member",
        name: displayName,
      }}
      progress={progress}
      loop={loop}
      demo={isPublicDemoToken(token)}
    />
  );
}
