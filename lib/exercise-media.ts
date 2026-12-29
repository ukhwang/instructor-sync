import { REHAB_EXERCISES } from "./exercises/rehab-db";
import { searchExercises } from "./exercises/master-db";
import { usableMediaUrl } from "./media-license";

export interface ExerciseMedia {
  video?: string;
  animatedFallback?: string;
  poster?: string;
  alt: string;
}

type HomeworkMediaSource = {
  name: string;
  cue?: string | null;
  exercise_snapshot?: {
    name?: string;
    media_url?: string | null;
    media_alt?: string | null;
    default_cue?: string | null;
  } | null;
};

// 출처 기록용 주소. 사용권이 확인되지 않아 화면에는 내보내지 않는다(lib/media-license.ts).
// 1. hasaneyldrm/exercises-dataset: 1,324개 고품질 180p 무한 루프 애니메이션 GIF
const GITHUB_GIF_CDN_BASE = "https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/videos";
const GITHUB_IMAGE_CDN_BASE = "https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/images";
// 2. yuhonas/free-exercise-db: 876개 고화질 포스터 사진
const GITHUB_FREE_EXERCISE_DB_BASE = "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises";

const MEDIA_BY_EXERCISE: Record<string, ExerciseMedia> = {
  // 기존 로컬 시드 호환성 유지
  "글루트 브릿지": {
    poster: "/exercise-media/glute-bridge.svg",
    alt: "글루트 브릿지 시작 자세와 엉덩이를 들어 올린 자세 안내",
  },
  "Glute Bridge": {
    poster: "/exercise-media/glute-bridge.svg",
    alt: "Glute bridge setup and raised position guide",
  },

  // 1. 척추·골반 5분 루틴
  "버드독 (Bird Dog)": {
    poster: `${GITHUB_FREE_EXERCISE_DB_BASE}/All_Fours_Quad_Stretch/0.jpg`,
    alt: "버드독 척추 골반 교차 안정화 동작 안내",
  },
  "글루트 브릿지 (Glute Bridge)": {
    poster: "/exercise-media/glute-bridge.svg",
    alt: "글루트 브릿지 둔근 수축 및 골반 수평 유지 동작 안내",
  },
  "데드버그 (Dead Bug)": {
    animatedFallback: `${GITHUB_GIF_CDN_BASE}/0276-iny3m5y.gif`,
    poster: `${GITHUB_FREE_EXERCISE_DB_BASE}/Dead_Bug/0.jpg`,
    alt: "데드버그 복부 긴장 및 팔다리 교차 이완 동작 안내",
  },

  // 2. 라운드숄더 3분 루틴
  "엎드려 Y-레이즈 (Prone Y-Raise)": {
    animatedFallback: `${GITHUB_GIF_CDN_BASE}/3541-PbzNu7c.gif`,
    alt: "엎드려 Y-레이즈 등 하부 승모근 수축 동작 안내",
  },
  "월 슬라이드 (Wall Slide)": {
    poster: `${GITHUB_IMAGE_CDN_BASE}/0659-LEH9jxP.jpg`,
    alt: "월 슬라이드 벽 밀착 어깨 가동성 동작 안내",
  },

  // 3. 고관절 가동성 4분 루틴
  "90-90 고관절 회전 스트레칭": {
    poster: `${GITHUB_FREE_EXERCISE_DB_BASE}/90_90_Hamstring/0.jpg`,
    alt: "90-90 고관절 안팎 회전 가동성 스트레칭 안내",
  },
  "런지 힙 플렉서 스트레칭": {
    animatedFallback: `${GITHUB_GIF_CDN_BASE}/1559-00fJk9E.gif`,
    poster: `${GITHUB_FREE_EXERCISE_DB_BASE}/Bodyweight_Walking_Lunge/0.jpg`,
    alt: "런지 힙 플렉서 골반 앞쪽 장요근 이완 스트레칭 안내",
  },

  // 4. 전신 기본 동작
  "스쿼트 (Squat)": {
    animatedFallback: `${GITHUB_GIF_CDN_BASE}/3132-b63ZzGe.gif`,
    poster: `${GITHUB_FREE_EXERCISE_DB_BASE}/Barbell_Full_Squat/0.jpg`,
    alt: "스쿼트 무릎과 둔근 정렬 동작 안내",
  },
  "스쿼트": {
    animatedFallback: `${GITHUB_GIF_CDN_BASE}/3132-b63ZzGe.gif`,
    poster: `${GITHUB_FREE_EXERCISE_DB_BASE}/Barbell_Full_Squat/0.jpg`,
    alt: "스쿼트 무릎과 둔근 정렬 동작 안내",
  },
  "플랭크 (Plank)": {
    animatedFallback: `${GITHUB_GIF_CDN_BASE}/0464-CosupLu.gif`,
    poster: `${GITHUB_FREE_EXERCISE_DB_BASE}/Plank/0.jpg`,
    alt: "플랭크 코어 정렬 및 복부 긴장 동작 안내",
  },
  "플랭크": {
    animatedFallback: `${GITHUB_GIF_CDN_BASE}/0464-CosupLu.gif`,
    poster: `${GITHUB_FREE_EXERCISE_DB_BASE}/Plank/0.jpg`,
    alt: "플랭크 코어 정렬 및 복부 긴장 동작 안내",
  },
  "런지 (Lunge)": {
    animatedFallback: `${GITHUB_GIF_CDN_BASE}/3470-kMzUs9Y.gif`,
    poster: `${GITHUB_FREE_EXERCISE_DB_BASE}/Bodyweight_Walking_Lunge/0.jpg`,
    alt: "런지 하체 균형 및 고관절 굴곡 동작 안내",
  },
  "런지": {
    animatedFallback: `${GITHUB_GIF_CDN_BASE}/3470-kMzUs9Y.gif`,
    poster: `${GITHUB_FREE_EXERCISE_DB_BASE}/Bodyweight_Walking_Lunge/0.jpg`,
    alt: "런지 하체 균형 및 고관절 굴곡 동작 안내",
  },
};

/**
 * 운동명으로 운동 DB 의 기본 코칭 태그를 찾는다.
 * 원장님이 코칭 태그를 고르지 않은 숙제에서 음성 코치 멘트로 쓴다.
 * ("글루트 브릿지 (Glute Bridge)" → 괄호를 떼고 "글루트 브릿지"로 다시 찾는다)
 */
export function getExerciseCoachingTags(name: string): string[] {
  const trimmed = name?.trim();
  if (!trimmed) return [];
  const candidates = [trimmed, trimmed.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim()].filter(
    (candidate, index, all) => candidate && all.indexOf(candidate) === index,
  );
  for (const candidate of candidates) {
    const match = searchExercises(candidate, { limit: 1 })[0];
    if (match && match.coachingTags.length > 0) return [...match.coachingTags];
  }
  return [];
}

/**
 * 운동명으로 등록된 GitHub 오픈소스 가이드 미디어 검색
 * 1. 정확한 매칭 우선
 * 2. 공백 제거 및 키워드 기반 스마트 매칭
 */
export function getExerciseMedia(name: string): ExerciseMedia | null {
  return onlyUsableMedia(findExerciseMedia(name));
}

/** 사용권이 확인된 주소만 남긴다. 남는 게 없으면 글 안내로 대신한다. */
function onlyUsableMedia(media: ExerciseMedia | null): ExerciseMedia | null {
  if (!media) return null;
  const video = usableMediaUrl(media.video);
  const animatedFallback = usableMediaUrl(media.animatedFallback);
  const poster = usableMediaUrl(media.poster);
  if (!video && !animatedFallback && !poster) return null;
  return {
    ...(video ? { video } : {}),
    ...(animatedFallback ? { animatedFallback } : {}),
    ...(poster ? { poster } : {}),
    alt: media.alt,
  };
}

function findExerciseMedia(name: string): ExerciseMedia | null {
  const trimmed = name?.trim();
  if (!trimmed) return null;

  if (MEDIA_BY_EXERCISE[trimmed]) {
    return MEDIA_BY_EXERCISE[trimmed];
  }

  const normalized = trimmed.toLowerCase().replace(/[\s\-_()]/g, "");

  if (normalized.includes("데드버그") || normalized.includes("deadbug")) {
    return MEDIA_BY_EXERCISE["데드버그 (Dead Bug)"];
  }
  if (normalized.includes("버드독") || normalized.includes("birddog")) {
    return MEDIA_BY_EXERCISE["버드독 (Bird Dog)"];
  }
  if (normalized.includes("브릿지") || normalized.includes("bridge")) {
    return MEDIA_BY_EXERCISE["글루트 브릿지 (Glute Bridge)"];
  }
  if (normalized.includes("y레이즈") || normalized.includes("yraise")) {
    return MEDIA_BY_EXERCISE["엎드려 Y-레이즈 (Prone Y-Raise)"];
  }
  if (normalized.includes("월슬라이드") || normalized.includes("wallslide")) {
    return MEDIA_BY_EXERCISE["월 슬라이드 (Wall Slide)"];
  }
  if (normalized.includes("9090") || normalized.includes("고관절회전")) {
    return MEDIA_BY_EXERCISE["90-90 고관절 회전 스트레칭"];
  }
  if (normalized.includes("장요근") || normalized.includes("힙플렉서") || normalized.includes("hipflexor")) {
    return MEDIA_BY_EXERCISE["런지 힙 플렉서 스트레칭"];
  }
  if (normalized.includes("스쿼트") || normalized.includes("squat")) {
    return MEDIA_BY_EXERCISE["스쿼트 (Squat)"];
  }
  if (normalized.includes("플랭크") || normalized.includes("plank")) {
    return MEDIA_BY_EXERCISE["플랭크 (Plank)"];
  }
  if (normalized.includes("런지") || normalized.includes("lunge")) {
    return MEDIA_BY_EXERCISE["런지 (Lunge)"];
  }

  // 3. 재활 통합 마스터 DB(rehab-db) 자동 검색 매칭
  const rehabMatch = REHAB_EXERCISES.find(
    (ex) =>
      ex.name === trimmed ||
      ex.koreanOnlyName === trimmed ||
      ex.englishName.toLowerCase() === trimmed.toLowerCase() ||
      normalized.includes(ex.koreanOnlyName.toLowerCase().replace(/[\s\-_()]/g, "")) ||
      (ex.englishName && normalized.includes(ex.englishName.toLowerCase().replace(/[\s\-_()]/g, "")))
  );
  if (rehabMatch) {
    return {
      animatedFallback: rehabMatch.gifUrl || undefined,
      poster: rehabMatch.posterUrl || undefined,
      alt: `${rehabMatch.name} 재활 동작 안내`,
    };
  }

  // 4. 운동 마스터 DB (1,334종) 스마트 매칭
  const masterMatches = searchExercises(trimmed, { limit: 1 });
  if (masterMatches.length > 0) {
    const match = masterMatches[0];
    if (match.gifUrl || match.posterUrl) {
      return {
        animatedFallback: match.gifUrl || undefined,
        poster: match.posterUrl || undefined,
        alt: `${match.nameKo} 동작 안내`,
      };
    }
  }

  return null;
}

export function getHomeworkExerciseMedia(item: HomeworkMediaSource): ExerciseMedia | null {
  const snapshot = item.exercise_snapshot;
  const snapshotUrl = usableMediaUrl(snapshot?.media_url);
  if (snapshot && snapshotUrl) {
    return {
      poster: snapshotUrl,
      alt: snapshot.media_alt?.trim() || `${snapshot.name || item.name} 동작 안내`,
    };
  }
  return getExerciseMedia(item.name);
}

export function getHomeworkExerciseDescription(item: HomeworkMediaSource): string {
  return item.cue?.trim()
    || item.exercise_snapshot?.default_cue?.trim()
    || `${item.name} 동작을 천천히 따라 해주세요.`;
}

export function exerciseMediaSources(media: ExerciseMedia): string[] {
  return [media.video, media.animatedFallback, media.poster].filter(
    (source): source is string => Boolean(source)
  );
}
