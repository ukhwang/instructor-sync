// 자동 생성 파일 — 직접 수정하지 마세요. 원본: scripts/free-exercise-db/build.mjs
// free-exercise-db(yuhonas/free-exercise-db, The Unlicense)에서 고른 재활·교정용 동작 초안.
// 모두 status 'draft' 라서 catalog 검색(published 만)에는 나오지 않는다. 이미지는 쓰지 않는다(media_url null).
import type { ExerciseRecord } from './types';

export type TempoTier = 'slow' | 'normal' | 'fast';

export interface FreeExerciseDbMeta {
  exercise_id: string;
  source_id: string;
  tempo_tier: TempoTier;
  body_parts: { body_part_id: string; role: 'strengthen' | 'release' | 'mobility' }[];
  merged_with: { seed: string | null; rehab: string | null; master: string | null };
}

export const TEMPO_TIER_SECONDS: Record<TempoTier, number> = {"slow":5,"normal":3,"fast":1.5};

export const FREE_EXERCISE_DB_DRAFTS: ExerciseRecord[] = [
  {
    "exercise_id": "fedb-90_90_Hamstring",
    "name": "90/90 햄스트링 스트레칭",
    "aliases": [
      "90/90 Hamstring",
      "누워서 무릎 펴기",
      "90-90 햄스트링"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "협동근:종아리",
      "허벅지",
      "초급",
      "스트레칭",
      "힘:밀기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "허벅지를 세워 잡은 채 무릎을 천천히 펴며 허벅지 뒤를 늘립니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:90_90_Hamstring (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Adductor",
    "name": "내전근 폼롤러 릴리즈",
    "aliases": [
      "Adductor",
      "허벅지 안쪽 폼롤러",
      "내전근 마사지"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:내전근",
      "고관절",
      "중급",
      "폼롤러 이완",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "폼롤러"
    ],
    "default_cue": "엎드려 허벅지 안쪽을 롤러에 올리고 아픈 곳에서 숨을 내쉬며 멈춥니다.",
    "default_sets": 3,
    "default_reps": "40초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 40,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Adductor (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Air_Bike",
    "name": "바이시클 크런치",
    "aliases": [
      "Air Bike",
      "에어 바이크",
      "자전거 크런치",
      "에어바이크"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "허리를 바닥에 붙인 채 팔꿈치와 반대 무릎을 번갈아 모읍니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Air_Bike (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-All_Fours_Quad_Stretch",
    "name": "네발 자세 대퇴사두 스트레칭",
    "aliases": [
      "All Fours Quad Stretch",
      "네발 허벅지 앞 스트레칭"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "허벅지",
      "무릎",
      "중급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "네발 자세에서 발을 잡고 골반을 바닥 쪽으로 밀어 허벅지 앞을 늘립니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:All_Fours_Quad_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Alternate_Heel_Touchers",
    "name": "얼터네이트 힐 터치",
    "aliases": [
      "Alternate Heel Touchers",
      "뒤꿈치 터치",
      "좌우 발꿈치 터치",
      "얼터네이트 힐터치"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "어깨를 살짝 든 채 옆구리를 접어 같은 쪽 발뒤꿈치를 터치합니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Alternate_Heel_Touchers (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Ankle_Circles",
    "name": "발목 돌리기",
    "aliases": [
      "Ankle Circles",
      "발목 원 그리기",
      "앵클 서클"
    ],
    "category": "발목/하체",
    "tags": [
      "주동근:종아리",
      "종아리",
      "발목",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "엄지발가락으로 큰 원을 그린다는 느낌으로 발목을 천천히 돌립니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Ankle_Circles (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Ankle_On_The_Knee",
    "name": "이상근 4자 스트레칭 (Figure-4)",
    "aliases": [
      "Ankle On The Knee",
      "누워서 4자 스트레칭",
      "피겨4 스트레칭",
      "이상근 스트레칭"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:둔근",
      "엉덩이",
      "고관절",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "접은 다리의 무릎을 바깥으로 밀며 엉덩이 깊은 곳을 늘립니다.",
    "default_sets": 3,
    "default_reps": "30초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Ankle_On_The_Knee (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Arm_Circles",
    "name": "팔 돌리기",
    "aliases": [
      "Arm Circles",
      "암 서클",
      "팔 원 그리기"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "협동근:승모근",
      "어깨",
      "초급",
      "스트레칭",
      "힘:밀기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "팔을 어깨 높이로 뻗고 작은 원에서 큰 원으로 천천히 돌립니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Arm_Circles (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Back_Flyes_-_With_Bands",
    "name": "밴드 리어 델트 플라이",
    "aliases": [
      "Back Flyes - With Bands",
      "밴드 백 플라이",
      "밴드 리버스 플라이"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "협동근:등 중부",
      "협동근:삼두근",
      "어깨",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "밴드",
      "기둥"
    ],
    "default_cue": "팔을 편 채 밴드를 양옆으로 벌리며 날개뼈를 모읍니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Back_Flyes_-_With_Bands (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Ball_Leg_Curl",
    "name": "짐볼 레그 컬",
    "aliases": [
      "Ball Leg Curl",
      "스위스볼 레그컬",
      "짐볼 햄스트링 컬"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "협동근:종아리",
      "협동근:둔근",
      "허벅지",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "짐볼"
    ],
    "default_cue": "골반을 든 채 발뒤꿈치로 짐볼을 엉덩이 쪽으로 굴려 당깁니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Ball_Leg_Curl (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Band_Hip_Adductions",
    "name": "밴드 고관절 내전",
    "aliases": [
      "Band Hip Adductions",
      "밴드 힙 어덕션",
      "밴드 안쪽 허벅지 당기기"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:내전근",
      "고관절",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "밴드",
      "기둥"
    ],
    "default_cue": "무릎을 편 채 다리를 몸 안쪽으로 천천히 당겨옵니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Band_Hip_Adductions (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Band_Pull_Apart",
    "name": "밴드 풀 어파트",
    "aliases": [
      "Band Pull Apart",
      "밴드 벌리기",
      "풀어파트"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "협동근:등 중부",
      "협동근:승모근",
      "어깨",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "밴드"
    ],
    "default_cue": "어깨를 내린 채 밴드를 가슴 앞에서 양옆으로 끝까지 벌립니다.",
    "default_sets": 3,
    "default_reps": "15회",
    "default_effort_kind": "reps",
    "default_rep_count": 15,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Band_Pull_Apart (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Bench_Dips",
    "name": "벤치 딥스",
    "aliases": [
      "Bench Dips",
      "의자 딥스",
      "체어 딥스"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:삼두근",
      "협동근:가슴",
      "협동근:삼각근",
      "팔",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸",
      "벤치",
      "의자"
    ],
    "default_cue": "어깨가 귀 쪽으로 솟지 않게 팔꿈치를 뒤로 굽혔다 폅니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Bench_Dips (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Bent-Knee_Hip_Raise",
    "name": "누워서 무릎 당겨 골반 들기",
    "aliases": [
      "Bent-Knee Hip Raise",
      "벤트니 힙 레이즈",
      "리버스 크런치 (무릎 굽힘)",
      "힙 레이즈 (무릎 굽힘)"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "무릎 각도를 유지한 채 아랫배 힘으로 골반을 바닥에서 살짝 말아 올립니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Bent-Knee_Hip_Raise (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Bent_Over_Two-Dumbbell_Row",
    "name": "덤벨 벤트오버 로우",
    "aliases": [
      "Bent Over Two-Dumbbell Row",
      "양손 덤벨 로우",
      "벤트오버 덤벨 로우",
      "덤벨 벤트오버로우"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:등 중부",
      "협동근:이두근",
      "협동근:광배근",
      "협동근:삼각근",
      "등",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "등을 곧게 편 채 상체를 숙이고 팔꿈치를 골반 쪽으로 당깁니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Bent_Over_Two-Dumbbell_Row (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Bodyweight_Squat",
    "name": "맨몸 스쿼트",
    "aliases": [
      "Bodyweight Squat",
      "에어 스쿼트",
      "기본 스쿼트"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:둔근",
      "협동근:햄스트링",
      "허벅지",
      "무릎",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "엉덩이를 뒤로 빼며 앉고 발 전체로 바닥을 밀며 일어납니다.",
    "default_sets": 3,
    "default_reps": "15회",
    "default_effort_kind": "reps",
    "default_rep_count": 15,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Bodyweight_Squat (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Bodyweight_Walking_Lunge",
    "name": "워킹 런지",
    "aliases": [
      "Bodyweight Walking Lunge",
      "맨몸 워킹 런지",
      "걸으며 런지",
      "워킹런지"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:종아리",
      "협동근:둔근",
      "협동근:햄스트링",
      "허벅지",
      "무릎",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "상체를 세우고 앞발 뒤꿈치로 밀며 한 걸음씩 나아갑니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Bodyweight_Walking_Lunge (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Burpees",
    "name": "버피",
    "aliases": [
      "Burpees",
      "버피 테스트"
    ],
    "category": "전신/유산소",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:가슴",
      "협동근:삼각근",
      "협동근:복근",
      "협동근:햄스트링",
      "협동근:종아리",
      "허벅지",
      "무릎",
      "중급",
      "유산소",
      "힘:밀기",
      "관절:복합",
      "템포:빠르게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "엎드릴 때 허리가 처지지 않게 하고 일어날 때 부드럽게 착지합니다.",
    "default_sets": 3,
    "default_reps": "8회",
    "default_effort_kind": "reps",
    "default_rep_count": 8,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 1.5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Burpees (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Butt_Kicks",
    "name": "벗킥",
    "aliases": [
      "Butt Kicks",
      "버트 킥",
      "제자리 뒤꿈치 차기"
    ],
    "category": "전신/유산소",
    "tags": [
      "주동근:햄스트링",
      "협동근:대퇴사두근",
      "협동근:종아리",
      "허벅지",
      "초급",
      "유산소",
      "힘:밀기",
      "관절:복합",
      "템포:빠르게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "제자리에서 가볍게 뛰며 뒤꿈치를 엉덩이 쪽으로 찹니다.",
    "default_sets": 3,
    "default_reps": "30회",
    "default_effort_kind": "reps",
    "default_rep_count": 30,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 1.5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Butt_Kicks (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Butt_Lift_Bridge",
    "name": "글루트 브릿지",
    "aliases": [
      "Butt Lift (Bridge)",
      "Glute Bridge",
      "브릿지",
      "힙 브릿지"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:둔근",
      "협동근:햄스트링",
      "엉덩이",
      "고관절",
      "초급",
      "근력",
      "힘:밀기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "골반을 말아올리며 엉덩이에 힘을 꽉 주고 1초 정지합니다.",
    "default_sets": 3,
    "default_reps": "15회",
    "default_effort_kind": "reps",
    "default_rep_count": 15,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 2,
    "source_note": "free-exercise-db:Butt_Lift_Bridge (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Calf_Raises_-_With_Bands",
    "name": "밴드 카프 레이즈",
    "aliases": [
      "Calf Raises - With Bands",
      "밴드 종아리 올리기"
    ],
    "category": "발목/하체",
    "tags": [
      "주동근:종아리",
      "종아리",
      "발목",
      "초급",
      "근력",
      "힘:밀기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "밴드"
    ],
    "default_cue": "밴드를 밟고 엄지발가락 쪽으로 눌러 발꿈치를 높이 들어 올립니다.",
    "default_sets": 3,
    "default_reps": "15회",
    "default_effort_kind": "reps",
    "default_rep_count": 15,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Calf_Raises_-_With_Bands (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Calf_Stretch_Hands_Against_Wall",
    "name": "벽 짚고 종아리 스트레칭",
    "aliases": [
      "Calf Stretch Hands Against Wall",
      "카프 스트레칭",
      "벽 종아리 스트레칭"
    ],
    "category": "발목/하체",
    "tags": [
      "주동근:종아리",
      "종아리",
      "발목",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸",
      "벽"
    ],
    "default_cue": "뒤꿈치를 바닥에 붙인 채 벽 쪽으로 몸을 기울여 종아리를 늘립니다.",
    "default_sets": 3,
    "default_reps": "30초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Calf_Stretch_Hands_Against_Wall (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Calves-SMR",
    "name": "종아리 폼롤러 릴리즈",
    "aliases": [
      "Calves-SMR",
      "종아리 폼롤러",
      "카프 폼롤링"
    ],
    "category": "발목/하체",
    "tags": [
      "주동근:종아리",
      "종아리",
      "발목",
      "중급",
      "폼롤러 이완",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "폼롤러"
    ],
    "default_cue": "종아리 아래에 롤러를 두고 발목을 돌리며 뭉친 곳을 풉니다.",
    "default_sets": 3,
    "default_reps": "40초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 40,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 2,
    "source_note": "free-exercise-db:Calves-SMR (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Cat_Stretch",
    "name": "고양이 자세 등 둥글게 말기",
    "aliases": [
      "Cat Stretch",
      "캣 스트레칭",
      "고양이 자세"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:척추기립근",
      "협동근:등 중부",
      "협동근:승모근",
      "허리",
      "코어",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "네발 자세에서 배를 끌어당기며 등을 천장 쪽으로 둥글게 밀어 올립니다.",
    "default_sets": 3,
    "default_reps": "15초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 15,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Cat_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Chest_Stretch_on_Stability_Ball",
    "name": "짐볼 가슴 스트레칭",
    "aliases": [
      "Chest Stretch on Stability Ball",
      "스위스볼 가슴 스트레칭",
      "가슴 스트레칭 (짐볼)"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:가슴",
      "가슴",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "짐볼"
    ],
    "default_cue": "팔꿈치를 볼 위에 올리고 가슴을 바닥 쪽으로 천천히 내립니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Chest_Stretch_on_Stability_Ball (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Childs_Pose",
    "name": "아기 자세",
    "aliases": [
      "Child's Pose",
      "차일드 포즈",
      "아기자세 스트레칭"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:척추기립근",
      "협동근:둔근",
      "협동근:등 중부",
      "허리",
      "코어",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "엉덩이를 발뒤꿈치에 앉히고 숨을 등으로 보내듯 길게 내쉽니다.",
    "default_sets": 3,
    "default_reps": "30초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Childs_Pose (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Chin_To_Chest_Stretch",
    "name": "턱 당겨 목 뒤 스트레칭",
    "aliases": [
      "Chin To Chest Stretch",
      "목 뒤 스트레칭",
      "고개 숙여 목 늘리기"
    ],
    "category": "목/상체",
    "tags": [
      "주동근:목",
      "협동근:승모근",
      "목",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "손을 뒤통수에 얹고 무게만 실어 턱을 가슴 쪽으로 천천히 내립니다.",
    "default_sets": 3,
    "default_reps": "20초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Chin_To_Chest_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Cross-Body_Crunch",
    "name": "크로스 바디 크런치",
    "aliases": [
      "Cross-Body Crunch",
      "대각선 크런치",
      "크로스바디 크런치"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "팔꿈치와 반대쪽 무릎을 몸통 가운데로 천천히 모읍니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Cross-Body_Crunch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Cross_Over_-_With_Bands",
    "name": "밴드 체스트 플라이",
    "aliases": [
      "Cross Over - With Bands",
      "밴드 크로스오버",
      "밴드 가슴 모으기"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:가슴",
      "협동근:이두근",
      "협동근:삼각근",
      "가슴",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "밴드",
      "기둥"
    ],
    "default_cue": "팔을 살짝 굽힌 채 큰 원을 그리듯 가슴 앞으로 모읍니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Cross_Over_-_With_Bands (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Crossover_Reverse_Lunge",
    "name": "리버스 런지 몸통 회전",
    "aliases": [
      "Reverse Lunge with Torso Rotation",
      "뒤로 런지하며 비틀기",
      "런지 트위스트"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:척추기립근",
      "협동근:복근",
      "협동근:외전근",
      "협동근:둔근",
      "협동근:햄스트링",
      "협동근:대퇴사두근",
      "허리",
      "코어",
      "중급",
      "스트레칭",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "뒤로 런지하며 앞다리 쪽으로 몸통을 돌리고 골반은 정면을 유지합니다.",
    "default_sets": 3,
    "default_reps": "8회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 8,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Crossover_Reverse_Lunge (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Crunches",
    "name": "크런치",
    "aliases": [
      "Crunches",
      "기본 크런치",
      "윗몸 말아 올리기"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "목을 당기지 말고 갈비뼈를 골반 쪽으로 말아 어깨만 들어 올립니다.",
    "default_sets": 3,
    "default_reps": "15회",
    "default_effort_kind": "reps",
    "default_rep_count": 15,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Crunches (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dancers_Stretch",
    "name": "앉아서 척추 비틀기",
    "aliases": [
      "Seated Spinal Twist",
      "시티드 스파이널 트위스트",
      "앉아서 몸통 회전 스트레칭"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:척추기립근",
      "협동근:외전근",
      "협동근:둔근",
      "허리",
      "코어",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "엉덩이를 바닥에 고르게 두고 키를 키우듯 세운 뒤 상체를 돌립니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Dancers_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dead_Bug",
    "name": "데드버그 (Deadbug)",
    "aliases": [
      "Dead Bug",
      "데드 버그",
      "죽은 벌레 자세"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "허리가 바닥에서 뜨지 않도록 아랫배를 바닥으로 누릅니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 2,
    "source_note": "free-exercise-db:Dead_Bug (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Bench_Press",
    "name": "덤벨 벤치프레스",
    "aliases": [
      "Dumbbell Bench Press",
      "덤벨 프레스",
      "덤벨 가슴 밀기"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:가슴",
      "협동근:삼각근",
      "협동근:삼두근",
      "가슴",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨",
      "벤치"
    ],
    "default_cue": "날개뼈를 모아 벤치에 고정하고 덤벨을 가슴 위로 밀어 올립니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Bench_Press (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Bicep_Curl",
    "name": "덤벨 바이셉스 컬",
    "aliases": [
      "Dumbbell Bicep Curl",
      "덤벨 컬",
      "이두 컬"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:이두근",
      "협동근:전완근",
      "팔",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "상체를 흔들지 말고 팔꿈치를 고정한 채 덤벨을 들어 올립니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Bicep_Curl (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Incline_Row",
    "name": "덤벨 인클라인 로우",
    "aliases": [
      "Dumbbell Incline Row",
      "체스트 서포티드 로우",
      "경사 벤치 덤벨 로우"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:등 중부",
      "협동근:이두근",
      "협동근:전완근",
      "협동근:광배근",
      "협동근:삼각근",
      "등",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨",
      "벤치"
    ],
    "default_cue": "가슴을 벤치에 붙이고 날개뼈를 먼저 모은 뒤 팔꿈치를 당깁니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Incline_Row (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Lunges",
    "name": "덤벨 런지",
    "aliases": [
      "Dumbbell Lunges",
      "덤벨 포워드 런지"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:종아리",
      "협동근:둔근",
      "협동근:햄스트링",
      "허벅지",
      "무릎",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "상체를 세운 채 앞으로 딛고 앞발 뒤꿈치로 밀어 돌아옵니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Lunges (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Lying_Pronation",
    "name": "덤벨 회내 운동",
    "aliases": [
      "Dumbbell Lying Pronation",
      "덤벨 라잉 회내",
      "아래팔 안쪽 돌리기"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:전완근",
      "손목",
      "중급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "덤벨",
      "벤치"
    ],
    "default_cue": "팔꿈치를 고정하고 손바닥이 아래를 향하도록 아래팔을 천천히 돌립니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Lying_Pronation (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Lying_Supination",
    "name": "덤벨 회외 운동",
    "aliases": [
      "Dumbbell Lying Supination",
      "덤벨 라잉 회외",
      "아래팔 바깥 돌리기"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:전완근",
      "손목",
      "중급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "덤벨",
      "벤치"
    ],
    "default_cue": "팔꿈치를 고정하고 손바닥이 위를 향하도록 아래팔을 천천히 돌립니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Lying_Supination (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Rear_Lunge",
    "name": "덤벨 리버스 런지",
    "aliases": [
      "Dumbbell Rear Lunge",
      "덤벨 리어 런지",
      "뒤로 런지",
      "덤벨 리어런지"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:종아리",
      "협동근:둔근",
      "협동근:햄스트링",
      "허벅지",
      "무릎",
      "중급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "한 발을 뒤로 딛어 앉고 앞발 전체로 바닥을 밀며 일어납니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Rear_Lunge (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Scaption",
    "name": "덤벨 스캡션",
    "aliases": [
      "Dumbbell Scaption",
      "Y 레이즈",
      "엄지 들고 대각선 들기"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "협동근:승모근",
      "어깨",
      "초급",
      "근력",
      "힘:밀기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "엄지를 위로 하고 몸 앞 대각선 방향으로 어깨 높이까지 듭니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Scaption (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Shoulder_Press",
    "name": "덤벨 숄더 프레스",
    "aliases": [
      "Dumbbell Shoulder Press",
      "덤벨 오버헤드 프레스",
      "앉아서 덤벨 프레스",
      "덤벨 시티드 숄더프레스"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "협동근:삼두근",
      "어깨",
      "중급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨",
      "벤치"
    ],
    "default_cue": "허리가 뜨지 않게 등을 기대고 덤벨을 머리 위로 밀어 올립니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Shoulder_Press (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Shrug",
    "name": "덤벨 슈러그",
    "aliases": [
      "Dumbbell Shrug",
      "어깨 으쓱 덤벨"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:승모근",
      "어깨",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "팔은 늘어뜨린 채 어깨를 귀 쪽으로 곧게 올리고 1초 멈춥니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Shrug (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Side_Bend",
    "name": "덤벨 사이드 벤드",
    "aliases": [
      "Dumbbell Side Bend",
      "덤벨 옆구리 굽히기",
      "덤벨 사이드벤드"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "골반은 고정하고 덤벨 쪽으로 옆구리를 천천히 기울였다 세웁니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Side_Bend (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Squat",
    "name": "덤벨 스쿼트",
    "aliases": [
      "Dumbbell Squat",
      "양손 덤벨 스쿼트"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:종아리",
      "협동근:둔근",
      "협동근:햄스트링",
      "협동근:척추기립근",
      "허벅지",
      "무릎",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "덤벨을 옆에 든 채 엉덩이를 뒤로 빼며 앉고 가슴을 세워 일어납니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Squat (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Squat_To_A_Bench",
    "name": "덤벨 벤치 스쿼트",
    "aliases": [
      "Dumbbell Squat To A Bench",
      "박스 스쿼트",
      "의자에 앉았다 일어나기"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:종아리",
      "협동근:둔근",
      "협동근:햄스트링",
      "협동근:척추기립근",
      "허벅지",
      "무릎",
      "중급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨",
      "벤치",
      "의자"
    ],
    "default_cue": "뒤쪽 벤치에 엉덩이가 살짝 닿을 때까지 앉았다 바로 일어납니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Squat_To_A_Bench (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dumbbell_Step_Ups",
    "name": "덤벨 스텝업",
    "aliases": [
      "Dumbbell Step Ups",
      "박스 덤벨 스텝업"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:종아리",
      "협동근:둔근",
      "협동근:햄스트링",
      "허벅지",
      "무릎",
      "중급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨",
      "벤치"
    ],
    "default_cue": "올라간 발 뒤꿈치로 밀어 서고 뒷발 반동은 쓰지 않습니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Dumbbell_Step_Ups (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Dynamic_Chest_Stretch",
    "name": "다이내믹 가슴 스트레칭",
    "aliases": [
      "Dynamic Chest Stretch",
      "팔 벌려 가슴 열기",
      "박수 스트레칭",
      "다이나믹 가슴 스트레칭"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:가슴",
      "협동근:등 중부",
      "가슴",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "팔을 편 채 앞에서 뒤로 크게 벌리며 가슴을 엽니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Dynamic_Chest_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Elbows_Back",
    "name": "팔꿈치 뒤로 모으기",
    "aliases": [
      "Elbows Back",
      "엘보 백",
      "가슴 열기 스트레칭"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:가슴",
      "협동근:삼각근",
      "가슴",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "손을 허리에 대고 팔꿈치를 뒤로 모아 가슴 앞을 엽니다.",
    "default_sets": 3,
    "default_reps": "20초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Elbows_Back (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Exercise_Ball_Crunch",
    "name": "짐볼 크런치",
    "aliases": [
      "Exercise Ball Crunch",
      "스위스볼 크런치"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "짐볼"
    ],
    "default_cue": "허리 곡선을 볼에 맡기고 갈비뼈를 골반 쪽으로 말아 올립니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Exercise_Ball_Crunch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Exercise_Ball_Pull-In",
    "name": "짐볼 니 턱",
    "aliases": [
      "Exercise Ball Pull-In",
      "짐볼 풀인",
      "스위스볼 니턱",
      "풀인 (짐볼)"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "짐볼"
    ],
    "default_cue": "푸시업 자세로 정강이를 볼에 올리고 무릎을 가슴 쪽으로 굴려 당깁니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Exercise_Ball_Pull-In (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-External_Rotation",
    "name": "옆으로 누워 덤벨 외회전",
    "aliases": [
      "External Rotation",
      "사이드라잉 외회전",
      "덤벨 외회전"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "어깨",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "덤벨",
      "벤치"
    ],
    "default_cue": "팔꿈치를 옆구리에 붙이고 90도를 유지한 채 손만 천장 쪽으로 엽니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:External_Rotation (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-External_Rotation_with_Band",
    "name": "밴드 숄더 외회전 (회전근개 강화)",
    "aliases": [
      "External Rotation with Band",
      "밴드 외회전",
      "어깨 외회전",
      "회전근개 운동"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "어깨",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "밴드",
      "기둥"
    ],
    "default_cue": "팔꿈치를 옆구리에 단단히 붙이고 손목만 바깥으로 엽니다.",
    "default_sets": 3,
    "default_reps": "15회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 15,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:External_Rotation_with_Band (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Flutter_Kicks",
    "name": "엎드려 플러터 킥",
    "aliases": [
      "Flutter Kicks",
      "리버스 플러터 킥",
      "엎드려 다리 번갈아 차기"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:둔근",
      "협동근:햄스트링",
      "엉덩이",
      "고관절",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸",
      "벤치"
    ],
    "default_cue": "엉덩이에 힘을 주고 다리를 골반 높이에서 작게 번갈아 차올립니다.",
    "default_sets": 3,
    "default_reps": "20회",
    "default_effort_kind": "reps",
    "default_rep_count": 20,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Flutter_Kicks (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Freehand_Jump_Squat",
    "name": "점프 스쿼트",
    "aliases": [
      "Freehand Jump Squat",
      "맨몸 점프 스쿼트",
      "점프스쿼트"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:종아리",
      "협동근:둔근",
      "협동근:햄스트링",
      "허벅지",
      "무릎",
      "중급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:빠르게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "앉았다가 발 앞쪽으로 바닥을 밀어 뛰고 무릎을 굽혀 부드럽게 착지합니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 1.5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Freehand_Jump_Squat (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Front_Dumbbell_Raise",
    "name": "덤벨 프론트 레이즈",
    "aliases": [
      "Front Dumbbell Raise",
      "앞으로 팔 들기",
      "덤벨 프론트레이즈"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "어깨",
      "초급",
      "근력",
      "힘:밀기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "반동 없이 팔을 앞으로 어깨 높이까지 들고 천천히 내립니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Front_Dumbbell_Raise (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Front_Leg_Raises",
    "name": "앞뒤 다리 스윙",
    "aliases": [
      "Front Leg Raises",
      "레그 스윙",
      "프론트 레그 스윙"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "허벅지",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "맨몸",
      "의자"
    ],
    "default_cue": "의자를 잡고 상체를 세운 채 다리를 앞뒤로 편하게 흔듭니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Front_Leg_Raises (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Glute_Kickback",
    "name": "네발 글루트 킥백",
    "aliases": [
      "Glute Kickback",
      "동키 킥",
      "네발 자세 다리 뒤로 차기"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:둔근",
      "협동근:햄스트링",
      "엉덩이",
      "고관절",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "허리가 꺾이지 않게 배에 힘을 주고 발바닥을 천장으로 밀어 올립니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Glute_Kickback (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Goblet_Squat",
    "name": "케틀벨 고블릿 스쿼트",
    "aliases": [
      "Goblet Squat",
      "고블릿 스쿼트",
      "고블렛 스쿼트",
      "케틀벨 고블릿스쿼트"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:종아리",
      "협동근:둔근",
      "협동근:햄스트링",
      "협동근:삼각근",
      "허벅지",
      "무릎",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "케틀벨"
    ],
    "default_cue": "케틀벨을 가슴에 붙여 들고 팔꿈치가 무릎 안쪽을 지나도록 앉습니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Goblet_Squat (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Groiners",
    "name": "그로이너",
    "aliases": [
      "Groiners",
      "스파이더맨 런지 점프",
      "그로이너스"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:내전근",
      "고관절",
      "중급",
      "스트레칭",
      "힘:당기기",
      "관절:복합",
      "템포:빠르게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "푸시업 자세에서 두 발을 손 옆으로 가볍게 뛰어 들였다 다시 뻗습니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 1.5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Groiners (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Hammer_Curls",
    "name": "덤벨 해머 컬",
    "aliases": [
      "Hammer Curls",
      "해머컬",
      "덤벨 해머컬"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:이두근",
      "팔",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "손바닥이 마주 보게 들고 팔꿈치를 옆구리에 붙인 채 굽힙니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Hammer_Curls (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Hamstring-SMR",
    "name": "햄스트링 폼롤러 릴리즈",
    "aliases": [
      "Hamstring-SMR",
      "허벅지 뒤 폼롤러"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "허벅지",
      "초급",
      "폼롤러 이완",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "폼롤러"
    ],
    "default_cue": "손으로 엉덩이를 들고 허벅지 뒤를 롤러 위에서 천천히 굴립니다.",
    "default_sets": 3,
    "default_reps": "40초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 40,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Hamstring-SMR (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-High_Knees",
    "name": "하이 니",
    "aliases": [
      "High Knees",
      "제자리 무릎 높이 뛰기",
      "하이니즈"
    ],
    "category": "전신/유산소",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:햄스트링",
      "협동근:종아리",
      "협동근:복근",
      "허벅지",
      "무릎",
      "초급",
      "유산소",
      "힘:밀기",
      "관절:복합",
      "템포:빠르게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "상체를 세우고 무릎을 번갈아 가슴 쪽으로 빠르게 올립니다.",
    "default_sets": 3,
    "default_reps": "30회",
    "default_effort_kind": "reps",
    "default_rep_count": 30,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 1.5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:High_Knees (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Hip_Circles_prone",
    "name": "네발 자세 고관절 돌리기",
    "aliases": [
      "Hip Circles (prone)",
      "힙 서클",
      "파이어 하이드런트 서클"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:외전근",
      "협동근:내전근",
      "고관절",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "네발 자세에서 허리를 고정하고 무릎으로 큰 원을 천천히 그립니다.",
    "default_sets": 3,
    "default_reps": "8회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 8,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Hip_Circles_prone (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Hip_Extension_with_Bands",
    "name": "밴드 힙 익스텐션",
    "aliases": [
      "Hip Extension with Bands",
      "밴드 다리 뒤로 차기",
      "밴드 고관절 신전"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:둔근",
      "협동근:햄스트링",
      "엉덩이",
      "고관절",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "밴드",
      "기둥"
    ],
    "default_cue": "허리를 꺾지 말고 엉덩이 힘으로 다리를 뒤로 밉니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Hip_Extension_with_Bands (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Hip_Flexion_with_Band",
    "name": "밴드 힙 플렉션",
    "aliases": [
      "Hip Flexion with Band",
      "밴드 무릎 올리기",
      "밴드 고관절 굴곡"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "허벅지",
      "무릎",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "밴드",
      "기둥"
    ],
    "default_cue": "상체를 세운 채 무릎을 골반 높이까지 올리고 잠시 멈춥니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Hip_Flexion_with_Band (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Hug_A_Ball",
    "name": "짐볼 안고 허리 늘리기",
    "aliases": [
      "Hug A Ball",
      "짐볼 허그",
      "볼 안고 쪼그려 앉기"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:척추기립근",
      "협동근:종아리",
      "협동근:둔근",
      "허리",
      "코어",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "짐볼"
    ],
    "default_cue": "볼을 끌어안고 엉덩이를 바닥 쪽으로 내리며 허리를 길게 늘립니다.",
    "default_sets": 3,
    "default_reps": "30초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Hug_A_Ball (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Hug_Knees_To_Chest",
    "name": "무릎 안고 허리 스트레칭",
    "aliases": [
      "Hug Knees To Chest",
      "양 무릎 가슴으로 당기기",
      "니 투 체스트"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:척추기립근",
      "협동근:둔근",
      "허리",
      "코어",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "무릎 아래쪽을 감싸 안고 가슴 쪽으로 부드럽게 당깁니다.",
    "default_sets": 3,
    "default_reps": "30초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Hug_Knees_To_Chest (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Iliotibial_Tract-SMR",
    "name": "장경인대 폼롤러 릴리즈",
    "aliases": [
      "Iliotibial Tract-SMR",
      "IT밴드 폼롤러",
      "허벅지 바깥 폼롤러"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:외전근",
      "고관절",
      "중급",
      "폼롤러 이완",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "폼롤러"
    ],
    "default_cue": "옆으로 누워 허벅지 바깥을 롤러에 올리고 견딜 만한 무게로 천천히 굴립니다.",
    "default_sets": 3,
    "default_reps": "40초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 40,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Iliotibial_Tract-SMR (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Inchworm",
    "name": "인치웜",
    "aliases": [
      "Inchworm",
      "자벌레 걷기",
      "인치 웜"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "허벅지",
      "초급",
      "스트레칭",
      "힘:밀기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "무릎을 편 채 손으로 바닥을 짚고 플랭크 자세까지 천천히 걸어 나갑니다.",
    "default_sets": 3,
    "default_reps": "6회",
    "default_effort_kind": "reps",
    "default_rep_count": 6,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Inchworm (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Incline_Push-Up",
    "name": "인클라인 푸시업",
    "aliases": [
      "Incline Push-Up",
      "경사 푸시업",
      "벤치 짚고 푸시업"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:가슴",
      "협동근:삼각근",
      "협동근:삼두근",
      "가슴",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸",
      "벤치"
    ],
    "default_cue": "머리부터 발끝까지 일직선을 유지하며 가슴을 벤치 끝으로 내립니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Incline_Push-Up (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Internal_Rotation_with_Band",
    "name": "밴드 숄더 내회전",
    "aliases": [
      "Internal Rotation with Band",
      "밴드 내회전",
      "어깨 내회전"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "어깨",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "밴드",
      "기둥"
    ],
    "default_cue": "팔꿈치를 옆구리에 붙이고 손을 배 쪽으로 천천히 당깁니다.",
    "default_sets": 3,
    "default_reps": "15회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 15,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Internal_Rotation_with_Band (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Isometric_Chest_Squeezes",
    "name": "손바닥 맞대고 가슴 조이기",
    "aliases": [
      "Isometric Chest Squeezes",
      "아이소메트릭 체스트 스퀴즈",
      "합장 가슴 운동"
    ],
    "category": "전신/유산소",
    "tags": [
      "주동근:가슴",
      "협동근:삼각근",
      "협동근:삼두근",
      "가슴",
      "초급",
      "점프",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "가슴 앞에서 두 손바닥을 맞대고 숨을 쉬며 서로 밀어냅니다.",
    "default_sets": 3,
    "default_reps": "15초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 15,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Isometric_Chest_Squeezes (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Isometric_Neck_Exercise_-_Front_And_Back",
    "name": "목 등척성 운동 (앞뒤)",
    "aliases": [
      "Isometric Neck Exercise - Front And Back",
      "목 아이소메트릭 앞뒤",
      "손으로 이마 밀기"
    ],
    "category": "목/상체",
    "tags": [
      "주동근:목",
      "목",
      "초급",
      "근력",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "고개는 움직이지 않게 고정하고 손과 머리를 서로 살살 밀어냅니다.",
    "default_sets": 3,
    "default_reps": "10초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 10,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Isometric_Neck_Exercise_-_Front_And_Back (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Isometric_Neck_Exercise_-_Sides",
    "name": "목 등척성 운동 (옆)",
    "aliases": [
      "Isometric Neck Exercise - Sides",
      "목 아이소메트릭 옆",
      "손으로 옆머리 밀기"
    ],
    "category": "목/상체",
    "tags": [
      "주동근:목",
      "목",
      "초급",
      "근력",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "고개를 똑바로 둔 채 옆머리와 손을 서로 살살 밀어냅니다.",
    "default_sets": 3,
    "default_reps": "10초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 10,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Isometric_Neck_Exercise_-_Sides (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Jumping_Jacks",
    "name": "점핑 잭",
    "aliases": [
      "Jumping Jacks",
      "팔벌려 뛰기",
      "점핑잭"
    ],
    "category": "전신/유산소",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:종아리",
      "협동근:삼각근",
      "허벅지",
      "무릎",
      "초급",
      "유산소",
      "힘:밀기",
      "관절:복합",
      "템포:빠르게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "발 앞쪽으로 가볍게 착지하며 팔과 다리를 동시에 벌렸다 모읍니다.",
    "default_sets": 3,
    "default_reps": "30회",
    "default_effort_kind": "reps",
    "default_rep_count": 30,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 1.5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Jumping_Jacks (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Kettlebell_Halo",
    "name": "케틀벨 헤일로",
    "aliases": [
      "Kettlebell Halo",
      "헤일로",
      "머리 둘레 케틀벨 돌리기"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "협동근:승모근",
      "협동근:등 중부",
      "협동근:복근",
      "협동근:삼두근",
      "어깨",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "케틀벨"
    ],
    "default_cue": "갈비뼈를 내리고 엉덩이를 조인 채 케틀벨을 머리 둘레로 천천히 돌립니다.",
    "default_sets": 3,
    "default_reps": "6회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 6,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Kettlebell_Halo (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Kettlebell_One-Legged_Deadlift",
    "name": "케틀벨 싱글 레그 데드리프트",
    "aliases": [
      "Kettlebell One-Legged Deadlift",
      "한 다리 데드리프트",
      "케틀벨 싱글 RDL"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "협동근:둔근",
      "협동근:척추기립근",
      "허벅지",
      "중급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "케틀벨"
    ],
    "default_cue": "골반이 돌아가지 않게 수평을 유지하며 엉덩이를 뒤로 밀어 숙입니다.",
    "default_sets": 3,
    "default_reps": "8회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 8,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Kettlebell_One-Legged_Deadlift (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Knee_Across_The_Body",
    "name": "누워서 무릎 넘기기 허리 비틀기",
    "aliases": [
      "Knee Across The Body",
      "누워서 척추 비틀기",
      "니 어크로스"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:둔근",
      "협동근:외전근",
      "협동근:척추기립근",
      "엉덩이",
      "고관절",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "어깨는 바닥에 둔 채 굽힌 무릎을 반대쪽으로 넘기고 숨을 내쉽니다.",
    "default_sets": 3,
    "default_reps": "30초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Knee_Across_The_Body (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Knee_Circles",
    "name": "무릎 돌리기",
    "aliases": [
      "Knee Circles",
      "니 서클",
      "무릎 돌리기 스트레칭"
    ],
    "category": "발목/하체",
    "tags": [
      "주동근:종아리",
      "협동근:햄스트링",
      "협동근:대퇴사두근",
      "종아리",
      "발목",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "두 발을 모으고 손을 무릎에 얹어 무릎으로 작은 원을 그립니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Knee_Circles (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Kneeling_Forearm_Stretch",
    "name": "무릎 꿇고 손목 전완 스트레칭",
    "aliases": [
      "Kneeling Forearm Stretch",
      "손목 스트레칭",
      "전완근 스트레칭"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:전완근",
      "손목",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "손가락이 무릎을 향하게 짚고 엉덩이를 뒤로 빼며 손목 안쪽을 늘립니다.",
    "default_sets": 3,
    "default_reps": "20초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Kneeling_Forearm_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Kneeling_Hip_Flexor",
    "name": "런지 & 힙 플렉서 스트레칭",
    "aliases": [
      "Kneeling Hip Flexor",
      "무릎 꿇고 장요근 스트레칭",
      "힙 플렉서 스트레칭"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "허벅지",
      "무릎",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "골반을 앞으로 밀어 장요근이 길어지는 느낌을 유지합니다.",
    "default_sets": 3,
    "default_reps": "30초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 2,
    "source_note": "free-exercise-db:Kneeling_Hip_Flexor (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Lateral_Raise_-_With_Bands",
    "name": "밴드 래터럴 레이즈",
    "aliases": [
      "Lateral Raise - With Bands",
      "밴드 사이드 레이즈",
      "밴드 옆으로 팔 들기"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "어깨",
      "초급",
      "근력",
      "힘:밀기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "밴드"
    ],
    "default_cue": "어깨를 으쓱하지 말고 팔을 어깨 높이까지만 옆으로 듭니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Lateral_Raise_-_With_Bands (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Latissimus_Dorsi-SMR",
    "name": "광배근 폼롤러 릴리즈",
    "aliases": [
      "Latissimus Dorsi-SMR",
      "겨드랑이 아래 폼롤러"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:광배근",
      "등",
      "초급",
      "폼롤러 이완",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "폼롤러"
    ],
    "default_cue": "겨드랑이 바로 아래를 롤러에 대고 몸을 살짝 돌려가며 풉니다.",
    "default_sets": 3,
    "default_reps": "40초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 40,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Latissimus_Dorsi-SMR (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Leg-Up_Hamstring_Stretch",
    "name": "누워서 다리 올려 햄스트링 스트레칭",
    "aliases": [
      "Leg-Up Hamstring Stretch",
      "누워서 햄스트링 스트레칭",
      "다리 올려 햄스트링 스트레칭"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "허벅지",
      "초급",
      "스트레칭",
      "힘:밀기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "반대 발은 바닥에 두고 올린 다리의 발바닥이 천장을 향하게 무릎을 폅니다.",
    "default_sets": 3,
    "default_reps": "30초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Leg-Up_Hamstring_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Leg_Lift",
    "name": "서서 다리 뒤로 들기",
    "aliases": [
      "Leg Lift",
      "스탠딩 레그 리프트",
      "스탠딩 글루트 킥백"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:둔근",
      "협동근:햄스트링",
      "엉덩이",
      "고관절",
      "초급",
      "근력",
      "힘:밀기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "맨몸",
      "의자"
    ],
    "default_cue": "의자를 잡고 상체를 세운 채 무릎을 굽혀 발꿈치를 엉덩이 쪽으로 올립니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Leg_Lift (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Lower_Back-SMR",
    "name": "허리 폼롤러 릴리즈",
    "aliases": [
      "Lower Back-SMR",
      "요추 폼롤러",
      "허리 아래 폼롤러"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:척추기립근",
      "허리",
      "코어",
      "초급",
      "폼롤러 이완",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "폼롤러"
    ],
    "default_cue": "허리에 통증이 있으면 멈추고, 아랫등 근육을 가볍게만 굴립니다.",
    "default_sets": 3,
    "default_reps": "30초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Lower_Back-SMR (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Middle_Back_Stretch",
    "name": "서서 허리 비틀기",
    "aliases": [
      "Middle Back Stretch",
      "스탠딩 몸통 회전 스트레칭",
      "등 가운데 스트레칭"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:등 중부",
      "협동근:복근",
      "협동근:광배근",
      "협동근:척추기립근",
      "등",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "골반은 정면에 둔 채 허리에 손을 얹고 상체만 천천히 돌립니다.",
    "default_sets": 3,
    "default_reps": "15초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 15,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Middle_Back_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Monster_Walk",
    "name": "몬스터 워크",
    "aliases": [
      "Monster Walk",
      "밴드 워크",
      "몬스터 걷기"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:외전근",
      "고관절",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "밴드"
    ],
    "default_cue": "무릎이 안으로 모이지 않게 버티며 작은 보폭으로 걷습니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Monster_Walk (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Mountain_Climbers",
    "name": "마운틴 클라이머",
    "aliases": [
      "Mountain Climbers",
      "마운틴클라이머",
      "등산가 자세"
    ],
    "category": "전신/유산소",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:가슴",
      "협동근:햄스트링",
      "협동근:삼각근",
      "허벅지",
      "무릎",
      "초급",
      "점프",
      "힘:당기기",
      "관절:복합",
      "템포:빠르게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "어깨는 손목 위에 두고 엉덩이 높이를 유지한 채 무릎을 번갈아 당깁니다.",
    "default_sets": 3,
    "default_reps": "20회",
    "default_effort_kind": "reps",
    "default_rep_count": 20,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 1.5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Mountain_Climbers (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Oblique_Crunches_-_On_The_Floor",
    "name": "옆으로 누워 오블리크 크런치",
    "aliases": [
      "Oblique Crunches - On The Floor",
      "사이드 크런치",
      "옆구리 크런치",
      "오블리크 크런치 (바닥)"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "옆으로 누워 팔꿈치를 골반 쪽으로 당기며 옆구리를 조입니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Oblique_Crunches_-_On_The_Floor (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-On_Your_Side_Quad_Stretch",
    "name": "옆으로 누워 허벅지 앞 스트레칭",
    "aliases": [
      "On Your Side Quad Stretch",
      "사이드라잉 대퇴사두 스트레칭"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "허벅지",
      "무릎",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "위쪽 발을 잡고 골반을 앞으로 밀어 허벅지 앞쪽을 늘립니다.",
    "default_sets": 3,
    "default_reps": "30초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:On_Your_Side_Quad_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-One-Arm_Dumbbell_Row",
    "name": "원암 덤벨 로우",
    "aliases": [
      "One-Arm Dumbbell Row",
      "한 팔 덤벨 로우",
      "벤치 짚고 덤벨 로우",
      "덤벨 원암 벤트오버 로우"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:등 중부",
      "협동근:이두근",
      "협동근:광배근",
      "협동근:삼각근",
      "등",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨",
      "벤치"
    ],
    "default_cue": "벤치를 짚고 등을 평평하게 유지한 채 덤벨을 골반 쪽으로 당깁니다.",
    "default_sets": 3,
    "default_reps": "12회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:One-Arm_Dumbbell_Row (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-One_Arm_Against_Wall",
    "name": "벽 짚고 광배근 스트레칭",
    "aliases": [
      "One Arm Against Wall",
      "한 팔 벽 스트레칭",
      "광배 스트레칭",
      "원암 벽 짚기"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:광배근",
      "등",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸",
      "벽"
    ],
    "default_cue": "굽힌 팔을 벽에 대고 몸을 기울여 겨드랑이 아래를 늘립니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:One_Arm_Against_Wall (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-One_Knee_To_Chest",
    "name": "한쪽 무릎 가슴으로 당기기",
    "aliases": [
      "One Knee To Chest",
      "싱글 니 투 체스트"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:둔근",
      "협동근:햄스트링",
      "협동근:척추기립근",
      "엉덩이",
      "고관절",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "한 다리는 바닥에 길게 두고 반대 무릎 아래를 잡아 가슴 쪽으로 당깁니다.",
    "default_sets": 3,
    "default_reps": "30초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:One_Knee_To_Chest (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Overhead_Stretch",
    "name": "머리 위로 깍지 끼고 몸통 늘리기",
    "aliases": [
      "Overhead Stretch",
      "오버헤드 스트레칭",
      "기지개 스트레칭"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "협동근:가슴",
      "협동근:전완근",
      "협동근:광배근",
      "협동근:삼두근",
      "코어",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "깍지 낀 손바닥을 천장으로 밀고 어깨는 귀에서 멀리 내립니다.",
    "default_sets": 3,
    "default_reps": "20초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Overhead_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Pelvic_Tilt_Into_Bridge",
    "name": "골반 기울이기에서 브릿지",
    "aliases": [
      "Pelvic Tilt Into Bridge",
      "펠빅 틸트 브릿지",
      "척추 분절 브릿지",
      "골반 틸트→브릿지"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:척추기립근",
      "허리",
      "코어",
      "중급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "꼬리뼈부터 등뼈를 하나씩 바닥에서 떼어 올렸다 같은 순서로 내립니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Pelvic_Tilt_Into_Bridge (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Peroneals-SMR",
    "name": "종아리 바깥 폼롤러 릴리즈",
    "aliases": [
      "Peroneals-SMR",
      "비골근 폼롤러"
    ],
    "category": "발목/하체",
    "tags": [
      "주동근:종아리",
      "종아리",
      "발목",
      "중급",
      "폼롤러 이완",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "폼롤러"
    ],
    "default_cue": "옆으로 누워 정강이 바깥쪽을 롤러 위에서 천천히 굴립니다.",
    "default_sets": 3,
    "default_reps": "30초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Peroneals-SMR (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Physioball_Hip_Bridge",
    "name": "짐볼 힙 브릿지",
    "aliases": [
      "Physioball Hip Bridge",
      "짐볼 힙 쓰러스트",
      "스위스볼 브릿지"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:둔근",
      "협동근:햄스트링",
      "엉덩이",
      "고관절",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "짐볼"
    ],
    "default_cue": "등 위쪽을 볼에 기대고 엉덩이를 조여 몸통이 수평이 될 때까지 올립니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Physioball_Hip_Bridge (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Piriformis-SMR",
    "name": "이상근 폼롤러 릴리즈",
    "aliases": [
      "Piriformis-SMR",
      "엉덩이 폼롤러",
      "둔근 폼롤러"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:둔근",
      "엉덩이",
      "고관절",
      "중급",
      "폼롤러 이완",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "폼롤러"
    ],
    "default_cue": "다리를 4자로 꼬고 꼰 쪽 엉덩이로 체중을 옮겨 천천히 굴립니다.",
    "default_sets": 3,
    "default_reps": "40초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 40,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Piriformis-SMR (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Plank",
    "name": "플랭크 (기본)",
    "aliases": [
      "Plank",
      "플랭크",
      "엘보 플랭크"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "엉덩이가 들리거나 허리가 꺾이지 않게 일직선을 유지합니다.",
    "default_sets": 3,
    "default_reps": "30초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 2,
    "source_note": "free-exercise-db:Plank (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Plie_Dumbbell_Squat",
    "name": "덤벨 플리에 스쿼트",
    "aliases": [
      "Plie Dumbbell Squat",
      "와이드 스쿼트",
      "스모 덤벨 스쿼트"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:복근",
      "협동근:종아리",
      "협동근:둔근",
      "협동근:햄스트링",
      "허벅지",
      "무릎",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "발을 넓게 벌려 발끝을 바깥으로 두고 무릎이 발끝 방향으로 가게 앉습니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Plie_Dumbbell_Squat (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Push-Up_Wide",
    "name": "와이드 푸시업",
    "aliases": [
      "Push-Up Wide",
      "넓게 짚고 푸시업"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:가슴",
      "협동근:복근",
      "협동근:삼각근",
      "협동근:삼두근",
      "가슴",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "손을 어깨보다 넓게 짚고 엉덩이가 처지지 않게 가슴을 내립니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Push-Up_Wide (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Push-Ups_-_Close_Triceps_Position",
    "name": "클로즈 그립 푸시업",
    "aliases": [
      "Push-Ups - Close Triceps Position",
      "좁게 짚고 푸시업",
      "삼두 푸시업"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:삼두근",
      "협동근:가슴",
      "협동근:삼각근",
      "팔",
      "중급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "팔꿈치를 옆구리에 붙인 채 가슴을 손 사이로 내립니다.",
    "default_sets": 3,
    "default_reps": "8회",
    "default_effort_kind": "reps",
    "default_rep_count": 8,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Push-Ups_-_Close_Triceps_Position (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Push_Up_to_Side_Plank",
    "name": "푸시업 투 사이드 플랭크",
    "aliases": [
      "Push Up to Side Plank",
      "푸시업 후 옆으로 돌기",
      "푸시업→사이드플랭크"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:가슴",
      "협동근:복근",
      "협동근:삼각근",
      "협동근:삼두근",
      "가슴",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "푸시업 한 번 뒤 몸통을 통째로 돌려 한 팔을 천장으로 뻗습니다.",
    "default_sets": 3,
    "default_reps": "6회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 6,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Push_Up_to_Side_Plank (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Pushups",
    "name": "기본 푸시업 (Push-Up)",
    "aliases": [
      "Pushups",
      "푸시업",
      "푸쉬업",
      "팔굽혀펴기"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:가슴",
      "협동근:삼각근",
      "협동근:삼두근",
      "가슴",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "손목과 팔꿈치가 일직선이 되도록 가슴을 내렸다 밉니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Pushups (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Quadriceps-SMR",
    "name": "대퇴사두 폼롤러 릴리즈",
    "aliases": [
      "Quadriceps-SMR",
      "허벅지 앞 폼롤러"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "허벅지",
      "무릎",
      "중급",
      "폼롤러 이완",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "폼롤러"
    ],
    "default_cue": "엎드려 허벅지 앞을 롤러에 올리고 다리 힘을 뺀 채 천천히 굴립니다.",
    "default_sets": 3,
    "default_reps": "40초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 40,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Quadriceps-SMR (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Reverse_Crunch",
    "name": "리버스 크런치",
    "aliases": [
      "Reverse Crunch",
      "누워서 골반 말아 올리기",
      "리버스크런치"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "반동 없이 아랫배로 골반을 갈비뼈 쪽으로 말아 올립니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Reverse_Crunch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Reverse_Flyes",
    "name": "엎드려 덤벨 리버스 플라이",
    "aliases": [
      "Reverse Flyes",
      "인클라인 리어 델트 플라이",
      "덤벨 리버스 플라이",
      "덤벨 리버스플라이"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "어깨",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "덤벨",
      "벤치"
    ],
    "default_cue": "가슴을 벤치에 대고 팔을 양옆으로 벌리며 날개뼈를 모읍니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Reverse_Flyes (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Rhomboids-SMR",
    "name": "등 상부 폼롤러 릴리즈",
    "aliases": [
      "Rhomboids-SMR",
      "능형근 폼롤러",
      "날개뼈 사이 폼롤러"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:등 중부",
      "협동근:승모근",
      "등",
      "중급",
      "폼롤러 이완",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "폼롤러"
    ],
    "default_cue": "팔을 가슴 앞에 교차해 날개뼈를 벌리고 등 위쪽을 천천히 굴립니다.",
    "default_sets": 3,
    "default_reps": "40초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 40,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Rhomboids-SMR (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Runners_Stretch",
    "name": "러너스 스트레칭",
    "aliases": [
      "Runner's Stretch",
      "런지 자세 햄스트링 스트레칭"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "협동근:종아리",
      "허벅지",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "앞발 뒤꿈치를 바닥에 붙이고 엉덩이를 뒤로 빼며 허벅지 뒤를 늘립니다.",
    "default_sets": 3,
    "default_reps": "30초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Runners_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Russian_Twist",
    "name": "러시안 트위스트",
    "aliases": [
      "Russian Twist",
      "앉아서 몸통 비틀기",
      "러시안트위스트"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "협동근:척추기립근",
      "코어",
      "중급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "등을 곧게 편 채 골반은 고정하고 가슴을 좌우로 돌립니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Russian_Twist (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Scissor_Kick",
    "name": "시저 킥",
    "aliases": [
      "Scissor Kick",
      "가위차기",
      "누워서 다리 교차"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "허리를 바닥에 붙인 채 다리를 낮게 들어 가위처럼 교차합니다.",
    "default_sets": 3,
    "default_reps": "20회",
    "default_effort_kind": "reps",
    "default_rep_count": 20,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Scissor_Kick (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Seated_Dumbbell_Palms-Down_Wrist_Curl",
    "name": "덤벨 리버스 리스트 컬 (손바닥 아래)",
    "aliases": [
      "Seated Dumbbell Palms-Down Wrist Curl",
      "손목 펴기",
      "덤벨 리버스 손목 컬"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:전완근",
      "손목",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "덤벨",
      "벤치"
    ],
    "default_cue": "손바닥을 아래로 두고 아래팔을 고정한 채 손등 쪽으로 손목을 젖힙니다.",
    "default_sets": 3,
    "default_reps": "15회",
    "default_effort_kind": "reps",
    "default_rep_count": 15,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Seated_Dumbbell_Palms-Down_Wrist_Curl (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Seated_Dumbbell_Palms-Up_Wrist_Curl",
    "name": "덤벨 리스트 컬 (손바닥 위)",
    "aliases": [
      "Seated Dumbbell Palms-Up Wrist Curl",
      "손목 굽히기",
      "덤벨 손목 컬",
      "덤벨 시티드 손바닥 위 리스트컬"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:전완근",
      "손목",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "덤벨",
      "벤치"
    ],
    "default_cue": "아래팔을 허벅지에 올려 고정하고 손목만 천천히 말아 올립니다.",
    "default_sets": 3,
    "default_reps": "15회",
    "default_effort_kind": "reps",
    "default_rep_count": 15,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Seated_Dumbbell_Palms-Up_Wrist_Curl (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Seated_Floor_Hamstring_Stretch",
    "name": "앉아서 한 다리 햄스트링 스트레칭",
    "aliases": [
      "Seated Floor Hamstring Stretch",
      "시티드 햄스트링 스트레칭"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "협동근:종아리",
      "허벅지",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "허리를 편 채 고관절부터 접어 뻗은 발 쪽으로 상체를 숙입니다.",
    "default_sets": 3,
    "default_reps": "30초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Seated_Floor_Hamstring_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Shoulder_Circles",
    "name": "어깨 돌리기",
    "aliases": [
      "Shoulder Circles",
      "숄더 롤",
      "어깨 원 그리기"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "협동근:승모근",
      "어깨",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "팔에 힘을 빼고 어깨를 앞, 위, 뒤, 아래로 크게 굴립니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Shoulder_Circles (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Shoulder_Press_-_With_Bands",
    "name": "밴드 숄더 프레스",
    "aliases": [
      "Shoulder Press - With Bands",
      "밴드 오버헤드 프레스"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "협동근:삼두근",
      "어깨",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "밴드"
    ],
    "default_cue": "갈비뼈가 들리지 않게 배에 힘을 주고 밴드를 머리 위로 밉니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Shoulder_Press_-_With_Bands (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Shoulder_Raise",
    "name": "어깨 으쓱했다 내리기",
    "aliases": [
      "Shoulder Raise",
      "숄더 레이즈",
      "맨몸 슈러그"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "협동근:광배근",
      "어깨",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "어깨를 귀 쪽으로 올렸다가 숨을 내쉬며 아래로 툭 떨어뜨립니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Shoulder_Raise (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Shoulder_Stretch",
    "name": "팔 가로질러 어깨 스트레칭",
    "aliases": [
      "Shoulder Stretch",
      "크로스 바디 숄더 스트레칭",
      "어깨 뒤 스트레칭"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "어깨",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "반대 팔로 팔꿈치 위를 감싸 가슴 쪽으로 당기고 어깨는 내립니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Shoulder_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Side-Lying_Floor_Stretch",
    "name": "옆으로 누워 옆구리 늘리기",
    "aliases": [
      "Side-Lying Floor Stretch",
      "사이드라잉 바닥 스트레칭",
      "누워서 광배 스트레칭"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:광배근",
      "등",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "위쪽 팔을 머리 위로 길게 뻗어 겨드랑이부터 골반까지 늘립니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Side-Lying_Floor_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Side_Bridge",
    "name": "사이드 플랭크",
    "aliases": [
      "Side Bridge",
      "Side Plank",
      "옆 플랭크"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "협동근:삼각근",
      "코어",
      "초급",
      "근력",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "아래쪽 옆구리를 들어 올려 어깨와 골반이 평행하게 유지합니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 2,
    "source_note": "free-exercise-db:Side_Bridge (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Side_Lateral_Raise",
    "name": "덤벨 사이드 레터럴 레이즈",
    "aliases": [
      "Side Lateral Raise",
      "사이드 레이즈",
      "덤벨 옆으로 들기"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "어깨",
      "초급",
      "근력",
      "힘:밀기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "팔꿈치를 살짝 굽혀 고정하고 어깨 높이까지만 옆으로 듭니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Side_Lateral_Raise (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Side_Leg_Raises",
    "name": "옆으로 다리 스윙",
    "aliases": [
      "Side Leg Raises",
      "사이드 레그 스윙",
      "좌우 다리 흔들기"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:내전근",
      "고관절",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "맨몸",
      "의자"
    ],
    "default_cue": "의자를 잡고 한 다리로 서서 반대 다리를 옆으로 편하게 흔듭니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Side_Leg_Raises (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Side_Lying_Groin_Stretch",
    "name": "옆으로 누워 내전근 스트레칭",
    "aliases": [
      "Side Lying Groin Stretch",
      "사이드라잉 그로인 스트레칭",
      "허벅지 안쪽 스트레칭"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:내전근",
      "협동근:햄스트링",
      "고관절",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "위쪽 다리의 무릎 뒤를 잡고 천장 쪽으로 당겨 허벅지 안쪽을 늘립니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Side_Lying_Groin_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Side_Neck_Stretch",
    "name": "상부 승모근 스트레칭",
    "aliases": [
      "Side Neck Stretch",
      "목 옆 스트레칭",
      "Upper Trapezius Stretch"
    ],
    "category": "목/상체",
    "tags": [
      "주동근:목",
      "목",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "손으로 머리를 부드럽게 옆으로 당겨 목 옆선을 늘립니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 2,
    "source_note": "free-exercise-db:Side_Neck_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Side_Wrist_Pull",
    "name": "손목 잡고 옆구리·어깨 늘리기",
    "aliases": [
      "Side Wrist Pull",
      "사이드 리스트 풀",
      "손목 당기기 스트레칭",
      "사이드 손목 당기기 스트레칭"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:삼각근",
      "협동근:전완근",
      "협동근:광배근",
      "어깨",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "반대 손으로 손목을 잡고 팔을 대각선 위로 당겨 어깨 뒤를 늘립니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Side_Wrist_Pull (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Single_Leg_Glute_Bridge",
    "name": "싱글 레그 글루트 브릿지",
    "aliases": [
      "Single Leg Glute Bridge",
      "한 다리 브릿지",
      "외발 브릿지"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:둔근",
      "협동근:햄스트링",
      "엉덩이",
      "고관절",
      "초급",
      "근력",
      "힘:밀기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "골반이 한쪽으로 기울지 않게 바닥 쪽 발뒤꿈치로 밀어 올립니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Single_Leg_Glute_Bridge (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Sit-Up",
    "name": "싯업",
    "aliases": [
      "Sit-Up",
      "윗몸일으키기",
      "윗몸 일으키기",
      "싯업 v2"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "목을 당기지 말고 등을 둥글게 말며 천천히 올라옵니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Sit-Up (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Spider_Crawl",
    "name": "스파이더 크롤",
    "aliases": [
      "Spider Crawl",
      "스파이더맨 크롤",
      "스파이더 푸시업"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "협동근:가슴",
      "협동근:삼각근",
      "협동근:삼두근",
      "코어",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "팔을 굽혀 몸을 낮춘 채 무릎을 같은 쪽 팔꿈치로 가져옵니다.",
    "default_sets": 3,
    "default_reps": "8회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 8,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Spider_Crawl (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Split_Squat_with_Dumbbells",
    "name": "덤벨 불가리안 스플릿 스쿼트",
    "aliases": [
      "Split Squat with Dumbbells",
      "덤벨 스플릿 스쿼트",
      "뒷발 올린 스플릿 스쿼트"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:둔근",
      "협동근:햄스트링",
      "허벅지",
      "무릎",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨",
      "벤치"
    ],
    "default_cue": "뒷발을 벤치에 올리고 앞다리로 수직으로 내려갔다 올라옵니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Split_Squat_with_Dumbbells (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Squats_-_With_Bands",
    "name": "밴드 스쿼트",
    "aliases": [
      "Squats - With Bands",
      "밴드 저항 스쿼트"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "협동근:종아리",
      "협동근:둔근",
      "협동근:햄스트링",
      "협동근:척추기립근",
      "허벅지",
      "무릎",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "밴드"
    ],
    "default_cue": "발 전체로 바닥을 누르며 무릎이 발끝 방향을 향하게 앉았다 일어납니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Squats_-_With_Bands (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Standing_Dumbbell_Calf_Raise",
    "name": "덤벨 스탠딩 카프 레이즈",
    "aliases": [
      "Standing Dumbbell Calf Raise",
      "덤벨 종아리 올리기",
      "덤벨 스탠딩 카프레이즈"
    ],
    "category": "발목/하체",
    "tags": [
      "주동근:종아리",
      "종아리",
      "발목",
      "중급",
      "근력",
      "힘:밀기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "발 앞쪽을 받침에 올리고 뒤꿈치를 끝까지 내렸다 높이 들어 올립니다.",
    "default_sets": 3,
    "default_reps": "15회",
    "default_effort_kind": "reps",
    "default_rep_count": 15,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Standing_Dumbbell_Calf_Raise (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Standing_Dumbbell_Triceps_Extension",
    "name": "덤벨 오버헤드 트라이셉스 익스텐션",
    "aliases": [
      "Standing Dumbbell Triceps Extension",
      "덤벨 스탠딩 트라이셉스 익스텐션",
      "머리 뒤 덤벨 펴기"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:삼두근",
      "팔",
      "초급",
      "근력",
      "힘:밀기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "팔꿈치를 귀 옆에 고정하고 덤벨을 머리 뒤로 내렸다 폅니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Standing_Dumbbell_Triceps_Extension (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Standing_Hip_Circles",
    "name": "서서 고관절 돌리기",
    "aliases": [
      "Standing Hip Circles",
      "스탠딩 힙 서클",
      "무릎 들고 원 그리기"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:외전근",
      "협동근:내전근",
      "고관절",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸",
      "벽"
    ],
    "default_cue": "벽을 잡고 무릎을 골반 높이로 들어 바깥으로 큰 원을 그립니다.",
    "default_sets": 3,
    "default_reps": "8회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 8,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Standing_Hip_Circles (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Standing_Hip_Flexors",
    "name": "서서 장요근 스트레칭",
    "aliases": [
      "Standing Hip Flexors",
      "스탠딩 힙 플렉서 스트레칭"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:대퇴사두근",
      "허벅지",
      "무릎",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "뒤꿈치를 들고 꼬리뼈를 말아 넣으며 뒤쪽 골반 앞을 늘립니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Standing_Hip_Flexors (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Standing_Lateral_Stretch",
    "name": "서서 옆구리 스트레칭",
    "aliases": [
      "Standing Lateral Stretch",
      "스탠딩 사이드 스트레칭",
      "스탠딩 옆구리 스트레칭"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "골반은 정면에 둔 채 한 팔을 머리 위로 올려 옆으로 기울입니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Standing_Lateral_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Standing_Pelvic_Tilt",
    "name": "서서 골반 기울이기",
    "aliases": [
      "Standing Pelvic Tilt",
      "스탠딩 펠빅 틸트",
      "골반 앞뒤 기울이기",
      "스탠딩 골반 틸트"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:척추기립근",
      "협동근:둔근",
      "허리",
      "코어",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "무릎을 살짝 굽히고 꼬리뼈를 앞으로 말아 넣었다가 풀어 줍니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Standing_Pelvic_Tilt (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Standing_Soleus_And_Achilles_Stretch",
    "name": "가자미근·아킬레스건 스트레칭",
    "aliases": [
      "Standing Soleus And Achilles Stretch",
      "무릎 굽혀 종아리 스트레칭",
      "솔레우스 스트레칭"
    ],
    "category": "발목/하체",
    "tags": [
      "주동근:종아리",
      "종아리",
      "발목",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "뒤꿈치를 바닥에 붙인 채 두 무릎을 굽혀 종아리 아래쪽을 늘립니다.",
    "default_sets": 3,
    "default_reps": "30초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Standing_Soleus_And_Achilles_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Standing_Toe_Touches",
    "name": "서서 앞으로 숙이기",
    "aliases": [
      "Standing Toe Touches",
      "스탠딩 토 터치",
      "선 자세 전굴"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "협동근:종아리",
      "허벅지",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "무릎은 살짝 풀고 상체 무게를 아래로 늘어뜨린 채 숨을 내쉽니다.",
    "default_sets": 3,
    "default_reps": "20초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Standing_Toe_Touches (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Step-up_with_Knee_Raise",
    "name": "스텝업 니 레이즈",
    "aliases": [
      "Step-up with Knee Raise",
      "스텝업 무릎 올리기",
      "박스 스텝업"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:둔근",
      "협동근:햄스트링",
      "협동근:대퇴사두근",
      "엉덩이",
      "고관절",
      "초급",
      "근력",
      "힘:밀기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸",
      "벤치"
    ],
    "default_cue": "올라간 발 뒤꿈치로 밀어 서고 반대 무릎을 골반 높이까지 올립니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Step-up_with_Knee_Raise (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Stiff-Legged_Dumbbell_Deadlift",
    "name": "덤벨 루마니안 데드리프트",
    "aliases": [
      "Stiff-Legged Dumbbell Deadlift",
      "덤벨 스티프 레그 데드리프트",
      "덤벨 RDL",
      "덤벨 스티프레그 데드리프트"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "협동근:둔근",
      "협동근:척추기립근",
      "허벅지",
      "초급",
      "근력",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "무릎 각도를 고정하고 엉덩이를 뒤로 밀며 허벅지 뒤가 당길 때까지 숙입니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Stiff-Legged_Dumbbell_Deadlift (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Stomach_Vacuum",
    "name": "스토마크 배큠",
    "aliases": [
      "Stomach Vacuum",
      "복부 진공 운동",
      "배 집어넣기",
      "드로인"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "숨을 끝까지 내쉬고 배꼽을 등 쪽으로 끌어당겨 그대로 버팁니다.",
    "default_sets": 3,
    "default_reps": "15초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 15,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Stomach_Vacuum (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Superman",
    "name": "슈퍼맨",
    "aliases": [
      "Superman",
      "엎드려 팔다리 들기",
      "슈퍼맨 자세"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:척추기립근",
      "협동근:둔근",
      "협동근:햄스트링",
      "허리",
      "코어",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "엎드려 엉덩이에 힘을 주고 팔과 다리를 낮게 들어 2초 멈춥니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Superman (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-The_Straddle",
    "name": "다리 벌리고 앞으로 숙이기",
    "aliases": [
      "The Straddle",
      "스트래들 스트레칭",
      "개각 전굴"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "협동근:내전근",
      "협동근:종아리",
      "허벅지",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "다리를 V자로 벌리고 허리를 편 채 손을 앞으로 걸어 나갑니다.",
    "default_sets": 3,
    "default_reps": "30초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 30,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:The_Straddle (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Torso_Rotation",
    "name": "짐볼 들고 몸통 회전",
    "aliases": [
      "Torso Rotation",
      "볼 토르소 로테이션",
      "몸통 돌리기"
    ],
    "category": "코어/척추",
    "tags": [
      "주동근:복근",
      "코어",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "짐볼"
    ],
    "default_cue": "볼을 앞으로 뻗어 들고 골반은 정면에 둔 채 상체를 좌우로 돌립니다.",
    "default_sets": 3,
    "default_reps": "10회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Torso_Rotation (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Tricep_Dumbbell_Kickback",
    "name": "덤벨 트라이셉스 킥백",
    "aliases": [
      "Tricep Dumbbell Kickback",
      "덤벨 킥백",
      "삼두 킥백"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:삼두근",
      "팔",
      "초급",
      "근력",
      "힘:밀기",
      "관절:단일",
      "템포:보통"
    ],
    "equipment": [
      "덤벨"
    ],
    "default_cue": "위팔을 몸통에 붙여 고정하고 팔꿈치만 뒤로 쭉 폅니다.",
    "default_sets": 3,
    "default_reps": "12회",
    "default_effort_kind": "reps",
    "default_rep_count": 12,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Tricep_Dumbbell_Kickback (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Triceps_Stretch",
    "name": "삼두 스트레칭",
    "aliases": [
      "Triceps Stretch",
      "팔 뒤 스트레칭",
      "오버헤드 삼두 스트레칭"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:삼두근",
      "협동근:광배근",
      "팔",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "머리 뒤로 굽힌 팔꿈치를 반대 손으로 부드럽게 당깁니다.",
    "default_sets": 3,
    "default_reps": "20초 (각)",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Triceps_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Upper_Back_Stretch",
    "name": "등 상부 스트레칭",
    "aliases": [
      "Upper Back Stretch",
      "깍지 끼고 등 둥글게",
      "상부 등 스트레칭"
    ],
    "category": "흉추/어깨",
    "tags": [
      "주동근:등 중부",
      "등",
      "초급",
      "스트레칭",
      "힘:버티기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "깍지 낀 손을 앞으로 밀며 등을 둥글게 말아 날개뼈 사이를 늘립니다.",
    "default_sets": 3,
    "default_reps": "20초",
    "default_effort_kind": "hold",
    "default_rep_count": null,
    "default_hold_seconds": 20,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Upper_Back_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Windmills",
    "name": "누워서 다리 넘기기 (윈드밀)",
    "aliases": [
      "Windmills",
      "윈드밀 스트레칭",
      "누워서 다리 교차 회전"
    ],
    "category": "고관절/둔근",
    "tags": [
      "주동근:외전근",
      "협동근:둔근",
      "협동근:햄스트링",
      "협동근:척추기립근",
      "고관절",
      "중급",
      "스트레칭",
      "힘:당기기",
      "관절:복합",
      "템포:보통"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "어깨를 바닥에 붙인 채 편 다리를 반대 손 쪽으로 넘겼다 돌아옵니다.",
    "default_sets": 3,
    "default_reps": "8회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 8,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 3,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Windmills (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Worlds_Greatest_Stretch",
    "name": "월드 그레이티스트 스트레칭",
    "aliases": [
      "World's Greatest Stretch",
      "세상에서 가장 좋은 스트레칭",
      "런지 회전 스트레칭"
    ],
    "category": "무릎/하체",
    "tags": [
      "주동근:햄스트링",
      "협동근:종아리",
      "협동근:둔근",
      "협동근:대퇴사두근",
      "허벅지",
      "중급",
      "스트레칭",
      "힘:버티기",
      "관절:복합",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "깊은 런지에서 같은 쪽 팔꿈치를 발 안쪽으로 내렸다 천장으로 펼칩니다.",
    "default_sets": 3,
    "default_reps": "5회 (각)",
    "default_effort_kind": "reps",
    "default_rep_count": 5,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": true,
    "content_version": 1,
    "source_note": "free-exercise-db:Worlds_Greatest_Stretch (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  },
  {
    "exercise_id": "fedb-Wrist_Circles",
    "name": "손목 돌리기",
    "aliases": [
      "Wrist Circles",
      "리스트 서클",
      "손목 원 그리기"
    ],
    "category": "가슴/팔",
    "tags": [
      "주동근:전완근",
      "손목",
      "초급",
      "스트레칭",
      "힘:당기기",
      "관절:단일",
      "템포:느리게"
    ],
    "equipment": [
      "맨몸"
    ],
    "default_cue": "팔을 옆으로 뻗고 손목만 천천히 크게 돌립니다.",
    "default_sets": 3,
    "default_reps": "10회",
    "default_effort_kind": "reps",
    "default_rep_count": 10,
    "default_hold_seconds": null,
    "default_seconds_per_rep": 5,
    "default_rest_seconds": 20,
    "default_per_side": false,
    "content_version": 1,
    "source_note": "free-exercise-db:Wrist_Circles (Unlicense)",
    "media_url": null,
    "media_alt": null,
    "source": "seed",
    "status": "draft"
  }
];

export const FREE_EXERCISE_DB_META: FreeExerciseDbMeta[] = [
  {
    "exercise_id": "fedb-90_90_Hamstring",
    "source_id": "90_90_Hamstring",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Adductor",
    "source_id": "Adductor",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "release"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Air_Bike",
    "source_id": "Air_Bike",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0003"
    }
  },
  {
    "exercise_id": "fedb-All_Fours_Quad_Stretch",
    "source_id": "All_Fours_Quad_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1512"
    }
  },
  {
    "exercise_id": "fedb-Alternate_Heel_Touchers",
    "source_id": "Alternate_Heel_Touchers",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0006"
    }
  },
  {
    "exercise_id": "fedb-Ankle_Circles",
    "source_id": "Ankle_Circles",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "ankle",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1368"
    }
  },
  {
    "exercise_id": "fedb-Ankle_On_The_Knee",
    "source_id": "Ankle_On_The_Knee",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": "rehab-piriformis-stretch",
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Arm_Circles",
    "source_id": "Arm_Circles",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Back_Flyes_-_With_Bands",
    "source_id": "Back_Flyes_-_With_Bands",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Ball_Leg_Curl",
    "source_id": "Ball_Leg_Curl",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Band_Hip_Adductions",
    "source_id": "Band_Hip_Adductions",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Band_Pull_Apart",
    "source_id": "Band_Pull_Apart",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Bench_Dips",
    "source_id": "Bench_Dips",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "elbow",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Bent-Knee_Hip_Raise",
    "source_id": "Bent-Knee_Hip_Raise",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0484"
    }
  },
  {
    "exercise_id": "fedb-Bent_Over_Two-Dumbbell_Row",
    "source_id": "Bent_Over_Two-Dumbbell_Row",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "upper_back",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0293"
    }
  },
  {
    "exercise_id": "fedb-Bodyweight_Squat",
    "source_id": "Bodyweight_Squat",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Bodyweight_Walking_Lunge",
    "source_id": "Bodyweight_Walking_Lunge",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1460"
    }
  },
  {
    "exercise_id": "fedb-Burpees",
    "source_id": "Burpees",
    "tempo_tier": "fast",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Butt_Kicks",
    "source_id": "Butt_Kicks",
    "tempo_tier": "fast",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Butt_Lift_Bridge",
    "source_id": "Butt_Lift_Bridge",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": "seed-1",
      "rehab": "rehab-glute-bridge",
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Calf_Raises_-_With_Bands",
    "source_id": "Calf_Raises_-_With_Bands",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "ankle",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Calf_Stretch_Hands_Against_Wall",
    "source_id": "Calf_Stretch_Hands_Against_Wall",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "ankle",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1377"
    }
  },
  {
    "exercise_id": "fedb-Calves-SMR",
    "source_id": "Calves-SMR",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "ankle",
        "role": "release"
      }
    ],
    "merged_with": {
      "seed": "seed-31",
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Cat_Stretch",
    "source_id": "Cat_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "lower_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Chest_Stretch_on_Stability_Ball",
    "source_id": "Chest_Stretch_on_Stability_Ball",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "upper",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1272"
    }
  },
  {
    "exercise_id": "fedb-Childs_Pose",
    "source_id": "Childs_Pose",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "lower_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Chin_To_Chest_Stretch",
    "source_id": "Chin_To_Chest_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "neck",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Cross-Body_Crunch",
    "source_id": "Cross-Body_Crunch",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0262"
    }
  },
  {
    "exercise_id": "fedb-Cross_Over_-_With_Bands",
    "source_id": "Cross_Over_-_With_Bands",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "upper",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Crossover_Reverse_Lunge",
    "source_id": "Crossover_Reverse_Lunge",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "lower_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Crunches",
    "source_id": "Crunches",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Dancers_Stretch",
    "source_id": "Dancers_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "lower_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Dead_Bug",
    "source_id": "Dead_Bug",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": "seed-17",
      "rehab": "rehab-dead-bug",
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Bench_Press",
    "source_id": "Dumbbell_Bench_Press",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "upper",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0289"
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Bicep_Curl",
    "source_id": "Dumbbell_Bicep_Curl",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "elbow",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Incline_Row",
    "source_id": "Dumbbell_Incline_Row",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "upper_back",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0327"
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Lunges",
    "source_id": "Dumbbell_Lunges",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0336"
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Lying_Pronation",
    "source_id": "Dumbbell_Lying_Pronation",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "wrist",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0347"
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Lying_Supination",
    "source_id": "Dumbbell_Lying_Supination",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "wrist",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0349"
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Rear_Lunge",
    "source_id": "Dumbbell_Rear_Lunge",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0381"
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Scaption",
    "source_id": "Dumbbell_Scaption",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Shoulder_Press",
    "source_id": "Dumbbell_Shoulder_Press",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0405"
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Shrug",
    "source_id": "Dumbbell_Shrug",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "upper_back",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0406"
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Side_Bend",
    "source_id": "Dumbbell_Side_Bend",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0407"
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Squat",
    "source_id": "Dumbbell_Squat",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0413"
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Squat_To_A_Bench",
    "source_id": "Dumbbell_Squat_To_A_Bench",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0291"
    }
  },
  {
    "exercise_id": "fedb-Dumbbell_Step_Ups",
    "source_id": "Dumbbell_Step_Ups",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0431"
    }
  },
  {
    "exercise_id": "fedb-Dynamic_Chest_Stretch",
    "source_id": "Dynamic_Chest_Stretch",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "upper",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1167"
    }
  },
  {
    "exercise_id": "fedb-Elbows_Back",
    "source_id": "Elbows_Back",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "upper",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Exercise_Ball_Crunch",
    "source_id": "Exercise_Ball_Crunch",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Exercise_Ball_Pull-In",
    "source_id": "Exercise_Ball_Pull-In",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0650"
    }
  },
  {
    "exercise_id": "fedb-External_Rotation",
    "source_id": "External_Rotation",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-External_Rotation_with_Band",
    "source_id": "External_Rotation_with_Band",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": "rehab-band-external-rotation",
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Flutter_Kicks",
    "source_id": "Flutter_Kicks",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Freehand_Jump_Squat",
    "source_id": "Freehand_Jump_Squat",
    "tempo_tier": "fast",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0514"
    }
  },
  {
    "exercise_id": "fedb-Front_Dumbbell_Raise",
    "source_id": "Front_Dumbbell_Raise",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0310"
    }
  },
  {
    "exercise_id": "fedb-Front_Leg_Raises",
    "source_id": "Front_Leg_Raises",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Glute_Kickback",
    "source_id": "Glute_Kickback",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Goblet_Squat",
    "source_id": "Goblet_Squat",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0534"
    }
  },
  {
    "exercise_id": "fedb-Groiners",
    "source_id": "Groiners",
    "tempo_tier": "fast",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Hammer_Curls",
    "source_id": "Hammer_Curls",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "elbow",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0313"
    }
  },
  {
    "exercise_id": "fedb-Hamstring-SMR",
    "source_id": "Hamstring-SMR",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "release"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-High_Knees",
    "source_id": "High_Knees",
    "tempo_tier": "fast",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Hip_Circles_prone",
    "source_id": "Hip_Circles_prone",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Hip_Extension_with_Bands",
    "source_id": "Hip_Extension_with_Bands",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Hip_Flexion_with_Band",
    "source_id": "Hip_Flexion_with_Band",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Hug_A_Ball",
    "source_id": "Hug_A_Ball",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "lower_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1338"
    }
  },
  {
    "exercise_id": "fedb-Hug_Knees_To_Chest",
    "source_id": "Hug_Knees_To_Chest",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "lower_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Iliotibial_Tract-SMR",
    "source_id": "Iliotibial_Tract-SMR",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "release"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Inchworm",
    "source_id": "Inchworm",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1471"
    }
  },
  {
    "exercise_id": "fedb-Incline_Push-Up",
    "source_id": "Incline_Push-Up",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "upper",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0493"
    }
  },
  {
    "exercise_id": "fedb-Internal_Rotation_with_Band",
    "source_id": "Internal_Rotation_with_Band",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Isometric_Chest_Squeezes",
    "source_id": "Isometric_Chest_Squeezes",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "upper",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Isometric_Neck_Exercise_-_Front_And_Back",
    "source_id": "Isometric_Neck_Exercise_-_Front_And_Back",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "neck",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Isometric_Neck_Exercise_-_Sides",
    "source_id": "Isometric_Neck_Exercise_-_Sides",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "neck",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Jumping_Jacks",
    "source_id": "Jumping_Jacks",
    "tempo_tier": "fast",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Kettlebell_Halo",
    "source_id": "Kettlebell_Halo",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Kettlebell_One-Legged_Deadlift",
    "source_id": "Kettlebell_One-Legged_Deadlift",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Knee_Across_The_Body",
    "source_id": "Knee_Across_The_Body",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Knee_Circles",
    "source_id": "Knee_Circles",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "ankle",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0257"
    }
  },
  {
    "exercise_id": "fedb-Kneeling_Forearm_Stretch",
    "source_id": "Kneeling_Forearm_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "wrist",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Kneeling_Hip_Flexor",
    "source_id": "Kneeling_Hip_Flexor",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": "seed-6",
      "rehab": "rehab-hip-flexor-lunge",
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Lateral_Raise_-_With_Bands",
    "source_id": "Lateral_Raise_-_With_Bands",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Latissimus_Dorsi-SMR",
    "source_id": "Latissimus_Dorsi-SMR",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "upper_back",
        "role": "release"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Leg-Up_Hamstring_Stretch",
    "source_id": "Leg-Up_Hamstring_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1576"
    }
  },
  {
    "exercise_id": "fedb-Leg_Lift",
    "source_id": "Leg_Lift",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Lower_Back-SMR",
    "source_id": "Lower_Back-SMR",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "lower_back",
        "role": "release"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Middle_Back_Stretch",
    "source_id": "Middle_Back_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "upper_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Monster_Walk",
    "source_id": "Monster_Walk",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0628"
    }
  },
  {
    "exercise_id": "fedb-Mountain_Climbers",
    "source_id": "Mountain_Climbers",
    "tempo_tier": "fast",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Oblique_Crunches_-_On_The_Floor",
    "source_id": "Oblique_Crunches_-_On_The_Floor",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0635"
    }
  },
  {
    "exercise_id": "fedb-On_Your_Side_Quad_Stretch",
    "source_id": "On_Your_Side_Quad_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0613"
    }
  },
  {
    "exercise_id": "fedb-One-Arm_Dumbbell_Row",
    "source_id": "One-Arm_Dumbbell_Row",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "upper_back",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0292"
    }
  },
  {
    "exercise_id": "fedb-One_Arm_Against_Wall",
    "source_id": "One_Arm_Against_Wall",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "upper_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1355"
    }
  },
  {
    "exercise_id": "fedb-One_Knee_To_Chest",
    "source_id": "One_Knee_To_Chest",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Overhead_Stretch",
    "source_id": "Overhead_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Pelvic_Tilt_Into_Bridge",
    "source_id": "Pelvic_Tilt_Into_Bridge",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "lower_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1422"
    }
  },
  {
    "exercise_id": "fedb-Peroneals-SMR",
    "source_id": "Peroneals-SMR",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "ankle",
        "role": "release"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Physioball_Hip_Bridge",
    "source_id": "Physioball_Hip_Bridge",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Piriformis-SMR",
    "source_id": "Piriformis-SMR",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "release"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Plank",
    "source_id": "Plank",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": "seed-18",
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Plie_Dumbbell_Squat",
    "source_id": "Plie_Dumbbell_Squat",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Push-Up_Wide",
    "source_id": "Push-Up_Wide",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "upper",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1311"
    }
  },
  {
    "exercise_id": "fedb-Push-Ups_-_Close_Triceps_Position",
    "source_id": "Push-Ups_-_Close_Triceps_Position",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "elbow",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Push_Up_to_Side_Plank",
    "source_id": "Push_Up_to_Side_Plank",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "upper",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0664"
    }
  },
  {
    "exercise_id": "fedb-Pushups",
    "source_id": "Pushups",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "upper",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": "rehab-standard-pushup",
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Quadriceps-SMR",
    "source_id": "Quadriceps-SMR",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "release"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Reverse_Crunch",
    "source_id": "Reverse_Crunch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0872"
    }
  },
  {
    "exercise_id": "fedb-Reverse_Flyes",
    "source_id": "Reverse_Flyes",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0383"
    }
  },
  {
    "exercise_id": "fedb-Rhomboids-SMR",
    "source_id": "Rhomboids-SMR",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "upper_back",
        "role": "release"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Runners_Stretch",
    "source_id": "Runners_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Russian_Twist",
    "source_id": "Russian_Twist",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0687"
    }
  },
  {
    "exercise_id": "fedb-Scissor_Kick",
    "source_id": "Scissor_Kick",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Seated_Dumbbell_Palms-Down_Wrist_Curl",
    "source_id": "Seated_Dumbbell_Palms-Down_Wrist_Curl",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "wrist",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Seated_Dumbbell_Palms-Up_Wrist_Curl",
    "source_id": "Seated_Dumbbell_Palms-Up_Wrist_Curl",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "wrist",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0401"
    }
  },
  {
    "exercise_id": "fedb-Seated_Floor_Hamstring_Stretch",
    "source_id": "Seated_Floor_Hamstring_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Shoulder_Circles",
    "source_id": "Shoulder_Circles",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Shoulder_Press_-_With_Bands",
    "source_id": "Shoulder_Press_-_With_Bands",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Shoulder_Raise",
    "source_id": "Shoulder_Raise",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Shoulder_Stretch",
    "source_id": "Shoulder_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Side-Lying_Floor_Stretch",
    "source_id": "Side-Lying_Floor_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "upper_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1358"
    }
  },
  {
    "exercise_id": "fedb-Side_Bridge",
    "source_id": "Side_Bridge",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": "seed-19",
      "rehab": "rehab-side-plank",
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Side_Lateral_Raise",
    "source_id": "Side_Lateral_Raise",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Side_Leg_Raises",
    "source_id": "Side_Leg_Raises",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Side_Lying_Groin_Stretch",
    "source_id": "Side_Lying_Groin_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Side_Neck_Stretch",
    "source_id": "Side_Neck_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "neck",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": "seed-39",
      "rehab": "rehab-upper-trap-stretch",
      "master": "ex-1403"
    }
  },
  {
    "exercise_id": "fedb-Side_Wrist_Pull",
    "source_id": "Side_Wrist_Pull",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "shoulder",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0721"
    }
  },
  {
    "exercise_id": "fedb-Single_Leg_Glute_Bridge",
    "source_id": "Single_Leg_Glute_Bridge",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Sit-Up",
    "source_id": "Sit-Up",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0735"
    }
  },
  {
    "exercise_id": "fedb-Spider_Crawl",
    "source_id": "Spider_Crawl",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Split_Squat_with_Dumbbells",
    "source_id": "Split_Squat_with_Dumbbells",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Squats_-_With_Bands",
    "source_id": "Squats_-_With_Bands",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Standing_Dumbbell_Calf_Raise",
    "source_id": "Standing_Dumbbell_Calf_Raise",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "ankle",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0417"
    }
  },
  {
    "exercise_id": "fedb-Standing_Dumbbell_Triceps_Extension",
    "source_id": "Standing_Dumbbell_Triceps_Extension",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "elbow",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0430"
    }
  },
  {
    "exercise_id": "fedb-Standing_Hip_Circles",
    "source_id": "Standing_Hip_Circles",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Standing_Hip_Flexors",
    "source_id": "Standing_Hip_Flexors",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Standing_Lateral_Stretch",
    "source_id": "Standing_Lateral_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0794"
    }
  },
  {
    "exercise_id": "fedb-Standing_Pelvic_Tilt",
    "source_id": "Standing_Pelvic_Tilt",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "lower_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1364"
    }
  },
  {
    "exercise_id": "fedb-Standing_Soleus_And_Achilles_Stretch",
    "source_id": "Standing_Soleus_And_Achilles_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "ankle",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Standing_Toe_Touches",
    "source_id": "Standing_Toe_Touches",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Step-up_with_Knee_Raise",
    "source_id": "Step-up_with_Knee_Raise",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Stiff-Legged_Dumbbell_Deadlift",
    "source_id": "Stiff-Legged_Dumbbell_Deadlift",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0432"
    }
  },
  {
    "exercise_id": "fedb-Stomach_Vacuum",
    "source_id": "Stomach_Vacuum",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Superman",
    "source_id": "Superman",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "lower_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-The_Straddle",
    "source_id": "The_Straddle",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Torso_Rotation",
    "source_id": "Torso_Rotation",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "trunk",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Tricep_Dumbbell_Kickback",
    "source_id": "Tricep_Dumbbell_Kickback",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "elbow",
        "role": "strengthen"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0333"
    }
  },
  {
    "exercise_id": "fedb-Triceps_Stretch",
    "source_id": "Triceps_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "elbow",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-0817"
    }
  },
  {
    "exercise_id": "fedb-Upper_Back_Stretch",
    "source_id": "Upper_Back_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "upper_back",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1365"
    }
  },
  {
    "exercise_id": "fedb-Windmills",
    "source_id": "Windmills",
    "tempo_tier": "normal",
    "body_parts": [
      {
        "body_part_id": "hip",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": null
    }
  },
  {
    "exercise_id": "fedb-Worlds_Greatest_Stretch",
    "source_id": "Worlds_Greatest_Stretch",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "knee",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1604"
    }
  },
  {
    "exercise_id": "fedb-Wrist_Circles",
    "source_id": "Wrist_Circles",
    "tempo_tier": "slow",
    "body_parts": [
      {
        "body_part_id": "wrist",
        "role": "mobility"
      }
    ],
    "merged_with": {
      "seed": null,
      "rehab": null,
      "master": "ex-1428"
    }
  }
];
