/**
 * 원장님 화면용 체키(AI 부원장) 대사·표정 규칙 — 순수 함수.
 *
 * 원장 화면은 정보 밀도가 높아서 회원 화면처럼 화면 모서리를 떠다니지 않는다.
 * 브리핑 카드·안내 배너 안에 자리 잡고, 지금 상황에 맞는 표정 한 장과 짧은 한 줄만 말한다.
 * 화면 코드는 "지금 숫자가 얼마인지"만 넘기고, 어떤 장면·대사를 쓸지는 여기서만 정한다.
 *
 * 표정은 기존 8장면(lib/cheki/scenes.ts)을 그대로 쓴다. 원장 화면용 새 장면은 만들지 않는다.
 * - 의심: 확인할 게 남아 있을 때 (빼꼼히 들여다보는 광각)
 * - 반창고: 통증 보고가 있을 때
 * - 체크!: 오늘 할 일이 끝났을 때
 * - 선글라스: 회원들이 순항 중일 때
 */
import type { ChekiScene } from "./types";

/** 대사 톤. 화면 강조(테두리)만 바꾸고, 빨강은 '위험'에만 쓴다. */
export type TrainerCueTone = "attention" | "calm" | "done" | "work";

export interface TrainerCue {
  scene: ChekiScene;
  message: string;
  tone: TrainerCueTone;
}

/** 원장 화면 대사는 한 줄로 읽혀야 한다. 이 길이를 넘으면 화면에서 줄이 바뀐다. */
export const TRAINER_CUE_MAX_LENGTH = 40;

export interface DashboardCueInput {
  /** 등록 회원 수 */
  memberCount: number;
  /** 케어 큐(확인할 회원) 수 */
  careCount: number;
  /** 오늘 수업 중 통증 기록이 있는 회원 수 */
  painCount: number;
  /** 오늘 수업 수 */
  lessonCount: number;
  /** 아직 끝나지 않은(예정된) 수업 수 */
  remainingLessonCount: number;
  /** 기록을 기다리는 숙제 수 (보냄·열람·하는 중) */
  pendingHomeworkCount: number;
}

/**
 * 오늘 대시보드(수업 전 3초 브리핑) 대사.
 * 우선순위: 등록 없음 → 통증 → 케어 큐 → 수업 없음 → 모두 마무리 → 남은 수업 → 기록 대기.
 */
export function dashboardCue({
  memberCount,
  careCount,
  painCount,
  lessonCount,
  remainingLessonCount,
  pendingHomeworkCount,
}: DashboardCueInput): TrainerCue {
  if (memberCount <= 0) {
    return { scene: "idle", message: "첫 회원을 등록하면 오늘 챙길 일을 모아 둘게요", tone: "calm" };
  }
  if (painCount > 0) {
    return {
      scene: "bandage",
      message: `통증을 남긴 회원 ${painCount}명 · 수업 전에 먼저 확인해요`,
      tone: "attention",
    };
  }
  if (careCount > 0) {
    return {
      scene: "suspicious",
      message: `오늘 먼저 챙겨볼 회원 ${careCount}명 있어요`,
      tone: "attention",
    };
  }
  if (lessonCount <= 0) {
    return { scene: "idle", message: "예약된 수업이 없어 여유로운 하루예요", tone: "calm" };
  }
  if (remainingLessonCount <= 0 && pendingHomeworkCount <= 0) {
    return { scene: "check", message: "오늘 수업과 숙제 모두 마무리됐어요", tone: "done" };
  }
  if (pendingHomeworkCount <= 0) {
    return {
      scene: "idle",
      message: `남은 수업 ${remainingLessonCount}개 · 숙제는 다 확인했어요`,
      tone: "calm",
    };
  }
  return {
    scene: "idle",
    message: `남은 수업 ${remainingLessonCount}개 · 숙제 기록을 기다리는 중이에요`,
    tone: "calm",
  };
}

export interface MemberListCueInput {
  memberCount: number;
  /** 잔여 회차가 적어 재등록 상담 대상인 회원 수 */
  renewalCount: number;
}

/** 회원 목록의 재등록 안내 배너 옆 대사. */
export function memberListCue({ memberCount, renewalCount }: MemberListCueInput): TrainerCue {
  if (memberCount <= 0) {
    return { scene: "idle", message: "첫 회원을 등록해 주세요", tone: "calm" };
  }
  if (renewalCount > 0) {
    return {
      scene: "suspicious",
      message: `재등록 상담할 회원 ${renewalCount}명 · 잔여 4회 이하예요`,
      tone: "attention",
    };
  }
  return { scene: "cool", message: `회원 ${memberCount}명 모두 순항 중이에요`, tone: "done" };
}

/** 숙제 출제 단계. loading 은 서버 저장 중, ready 는 링크가 만들어져 공유만 남은 상태. */
export type HomeworkCueStage = "idle" | "loading" | "ready" | "error";

export interface HomeworkCueInput {
  /** 지금 담긴 운동 수 */
  exerciseCount: number;
  /** 숙제를 받을 회원 이름 */
  memberName?: string | null;
}

/** 숙제 출제 화면 인라인 도우미 대사. 10초 출제 흐름을 방해하지 않게 한 줄만 말한다. */
export function homeworkCue(stage: HomeworkCueStage, { exerciseCount, memberName }: HomeworkCueInput): TrainerCue {
  const name = memberName?.trim() || "회원";
  switch (stage) {
    case "loading":
      return { scene: "suspicious", message: "잠깐만요, 숙제를 만드는 중이에요", tone: "work" };
    case "ready":
      return {
        scene: "check",
        message: `${name}님 숙제 준비 완료 · 카톡으로 보내면 돼요`,
        tone: "done",
      };
    case "error":
      return { scene: "suspicious", message: "숙제를 만들지 못했어요 · 한 번 더 눌러 주세요", tone: "attention" };
    case "idle":
    default:
      return exerciseCount > 0
        ? { scene: "idle", message: `${exerciseCount}개 동작이면 충분해요 · 그대로 보내 볼까요`, tone: "calm" }
        : { scene: "idle", message: "회원을 고르고 운동을 담아 보세요", tone: "calm" };
  }
}
