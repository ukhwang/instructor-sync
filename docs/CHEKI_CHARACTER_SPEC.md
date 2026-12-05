# 체키(Cheki) 캐릭터 확정 사양 및 웹앱 연동 가이드

- 상태: 사양 확정 (2026-12-04, 지욱). 코드는 `구현됨 · 로컬 검증됨(단위 테스트·타입체크·린트)`.
- 회원 화면 연결: `feat/cheki-dot` (PR #6)에 적용. 플로팅 QA 화면 `/demo/cheki-float`. 실기기·카카오톡 인앱 확인은 아직 안 됨.
- 미리보기: `/demo/cheki` (장면 8종, 공개 경로), `/demo/cheki-float` (모서리 배회, 공개 경로)
- 장면별 키프레임: `docs/assets/cheki-keyframes.png`

## 1. 캐릭터 확정 사양

| 항목 | 확정값 |
|---|---|
| 이름 | 체키 (Cheki). 연필로 "체크"하는 캐릭터 |
| 표현 방식 | 픽셀 아트. 선화·저화질 짤 질감은 쓰지 않음 |
| 해상도 | 캐릭터 24×36 픽셀. 무대는 32×44 (점프·소품용 여백 4px) |
| 확대 | 정수배만 (기본 6배 → 192×264). 2.5배 같은 배율 금지 |
| 프레임 | 7fps 고정. 올리지 않는다 (하찮음의 핵심) |
| 몸통 | 흰색 `#fbfbfa`, 오른쪽 2줄만 그림자 `#e9e9e6` |
| 지우개·밴드 | 먹색 `#262626` / 회색 밴드 `#c4c4c4` 1줄 |
| 깎은 부분 | 나무 `#ecdcc4`, 그림자 `#dcc6a6`, 심 `#4a4a4a` |
| 외곽선 | `#1d1d1d` 1px, 실루엣에서 자동 생성 |
| 눈 | 2×2 꽉 찬 점. 흰자 없음 |
| 눈썹 (시그니처) | 비대칭. 왼쪽 3칸은 안쪽 끝이 한 칸 내려감, 오른쪽 3칸은 바깥으로 올라가며 항상 왼쪽보다 높음. 두께 1px + 바로 아래 회색 그림자 `#b8b8b5` ("살짝 찐하게") |
| 입 | 기본은 한쪽만 올라간 비웃음(smirk) |
| 팔 | 관절 없는 2×2 뭉툭한 팔. 오른손은 소품을 들 때 따로 떨어져 나옴 |
| 다리 | 없음. 공중 부양 + 바닥 그림자 |
| 주머니 | 몸통 아래쪽 옅은 회색 선 `#9a9a96`. 모든 소품은 여기서 나옴 |
| 포인트 색 | 효과(체크 자국, 반짝이, 땀, 음파)는 앱 브랜드 코발트 `#2563EB`만 사용. 빨강 `#E0352B`은 의심 안경·레드카드 소품 전용 |

원본 픽셀 좌표는 `lib/cheki/sprite.ts`가 유일한 기준이다. 디자인을 바꿀 때는 이 파일을 고친다.

## 2. 확정 장면 (8종)

공통 흐름: 주머니 뒤적 → 소품 꺼냄 → 장면 고유 모션 → 대기 동작을 정해진 횟수만큼 반복한 뒤 대표 자세로 멈춤.

| 키 | 이름 | 앱 순간 | 고유 모션 |
|---|---|---|---|
| `idle` | 기본 | 대기, 말풍선 옆 | 둥둥, 가끔 오른쪽 눈썹 까딱 |
| `suspicious` | 의심 | 숙제 완료 시 4번에 1번꼴 | 빨간 네모 안경 착용 → 광각(줌+어안)으로 얼굴이 다가옴, 렌즈 반짝 |
| `redCard` | 레드카드 | 경고, 숙제 연속 2회 이상 밀림 | 웅크렸다 카드 번쩍 → 화면 붉게 번쩍 + 흔들림 |
| `check` | 체크! | 숙제 완료 제출 성공 | 연필심으로 바닥에 코발트 체크 그림 → 점프 스핀 → 착지 찌그러짐 |
| `whistle` | 호루라기 | 운동 시작, 카운트 | 박자마다 펀치 줌 + 음파 |
| `cool` | 선글라스 | 연속 달성 3일 이상 | 웅크림 → 좌우 슬라이드 + 잔상 |
| `bandage` | 반창고 | 아파요(통증 부위 선택) | 젖혔다 던져서 화면 유리에 반창고 탁 → 시계추 흔들림 |
| `alarm` | 알람시계 | 좀 있다 할게요 | 시계를 바닥에 두고 기대서 졸기, Z |

모션은 장면끼리 겹치지 않게 나눈다. 광각 확대는 `suspicious`, `whistle` 두 장면에만 쓴다. 새 장면을 추가할 때도 이미 쓴 모션은 피한다.

## 3. 구조

```
lib/cheki/
  types.ts      장면 이름·프레임 상태 타입, Zod 스키마 (ChekiSceneSchema, ChekiPropsSchema)
  sprite.ts     팔레트, 눈썹·눈·입 좌표, 소품·효과 그리기 함수
  scenes.ts     장면 타임라인 (프레임 번호 → 상태), CHEKI_FPS = 7
  engine.ts     buildLayers + renderFrame (React 없음, 순수 함수)
  triggers.ts   앱 이벤트 → 장면 규칙 (ChekiEventSchema, sceneForEvent)
  roam.ts       모서리 배회 상태 머신 (등장·머무름·퇴장·숨김 이동, 인터럽트, 정착)
  move.ts       회피로 자리를 옮길 때의 방향·거리 (classifyMove — 이동 표정을 붙일 자리)
  avoid.ts      텍스트·버튼 충돌 회피 계산 (가장 가까운 빈 여백, 순수 함수)
  trainer.ts    원장 화면 대사·표정 규칙 (dashboardCue · memberListCue · homeworkCue)
components/cheki/
  useChekiPlayer.ts  재생 로직 훅 (7fps, 유한 반복, 동작 줄이기, 탭 숨김·paused 시 정지)
  ChekiCanvas.tsx    상태 한 장을 그리기만 하는 컴포넌트
  Cheki.tsx          <Cheki scene=... /> / <ConnectedCheki /> (스토어 연결형)
  FloatingCheki.tsx  모서리 배회 + 충돌 회피 플로팅 (회원 화면에 두는 것)
  ChekiCoach.tsx     원장 화면 인라인 도우미 + 완료 리액션 (ChekiCoach · ChekiReaction)
  ChekiGallery.tsx   QA 미리보기
stores/cheki-store.ts  Zustand: 지금 장면(scene)과 재생 번호(playId)만 가짐
app/demo/cheki/page.tsx 미리보기 화면 (장면 8종)
app/demo/cheki-float/page.tsx 미리보기 화면 (모서리 배회)
app/demo/cheki-trainer/page.tsx 미리보기 화면 (원장 화면 인라인 도우미)
tests/cheki.test.mjs    장면·렌더·규칙·배회·충돌 회피 테스트
tests/cheki-trainer.test.mjs 원장 화면 대사 규칙 테스트
```

렌더링 방식: 스프라이트 PNG를 쓰지 않고 캔버스에 직접 찍는다. 장면이 전부 코드라서 이미지 파일이 0개다. 장면을 고칠 때 좌표만 바꾸면 되고, 광각·회전·잔상 같은 변형을 프레임마다 계산할 수 있다. 라이브러리도 추가하지 않는다.

### 앱 규칙과 맞춘 부분

- 서버 데이터와 UI 상태 분리: 스토어에는 장면 이름과 재생 번호만 있다. 연속 달성 일수, 밀린 숙제 수는 서버 데이터(TanStack Query·서버 컴포넌트)에서 계산해서 `emit({ type: "streak", days })`처럼 이벤트로만 넘긴다.
- 모션 규칙 (`lib/motion.ts`, "무한 반복 없음"): 대기 구간은 `holdLoops`(기본 2, 최대 6)번만 돌고 멈춘다. 시스템의 "동작 줄이기"가 켜져 있으면 대표 자세 한 장만 보여준다.
- Zod: 장면 이름, 컴포넌트 입력, 이벤트를 모두 스키마로 검증한다. 잘못된 입력은 무시하거나 기본 장면으로 대체하고, 화면을 깨뜨리지 않는다.
- 로직은 훅(`useChekiPlayer`)과 순수 함수(`engine`, `triggers`)에 있고, 화면 컴포넌트는 그리기만 한다.

## 4. 회원 화면 연결 (적용됨 · `feat/cheki-dot`, PR #6 · 후속 폴리시 PR #7)

체키는 회원 화면 아래쪽 모서리에 붙는 플로팅 컴포넌트 하나로 둔다. 스토어 장면(`scene`)은 하나이고, 화면 안에 정지 컷(`<Cheki scene="idle" />`)이 함께 있어도 같은 도트 체키다 (옛 SVG 연필은 더 이상 쓰지 않는다).

### 4-1. 모서리 배회 플로팅 (`components/cheki/FloatingCheki.tsx`)

- `<ConnectedCheki scale={2} paused={숨김} />` (64×88)를 감싼다. 정수배만 허용하므로 2배.
- `fixed` · 하단 96px(`bottom-24`, 하단 버튼 h-16 위) · 좌우 12px · `z-[55]` · **`pointer-events-none`** — 아래 버튼 터치를 막지 않는다. `z-[55]` 는 음성 코치(`z-50`) 위, 바텀시트(`z-60`) 아래다.
- 단계 (확정값은 `lib/cheki/roam.ts`):
  1. 등장: 화면 밖 `translate3d(±88px, 0, 0)` → `translate3d(0, 0, 0)`, 0.35s `cubic-bezier(0.34, 1.56, 0.64, 1)`, opacity 0 → 1
  2. 머무름: 4.5초 (그동안 7fps 재생)
  3. 퇴장: 다시 화면 밖으로 0.3s `ease-in`, opacity 1 → 0
  4. 숨김 이동 1.5초: `visibility: hidden` + 재생 루프 정지(`paused`)로 CPU·램 0. 이때 앵커만 right ↔ left 로 바꾼다(`transition: none`)
  5. 반대편 등장: 같은 스프링 팝
- 우 → 좌 → 우 3번 등장(왕복 2회)한 뒤 우하단에 정착한다. 무한 반복 없음(`lib/motion.ts`) 규칙을 따른다.
- `left`/`right` 는 보이지 않을 때만 바꾸고, 애니메이션은 `transform: translate3d()` 와 `opacity` 만 쓴다.
- 이벤트 우선 인터럽트: 스토어 `playId` 가 오르면 숨김·퇴장 중이어도 지금 코너에서 바로 나타나 그 장면을 튼다. 머무는 중이면 그 자리에서 재생만 한다.
- '동작 줄이기'가 켜져 있으면 배회하지 않고 우하단 정지 컷으로만 둔다.
- `keepVisible`(음성 코치 진행 중)이면 머무름 뒤 사라지지 않고 그 자리를 지킨다. 숨김·퇴장 중이어도 새 세트 이벤트가 오면 다시 나타난다.
- 회피로 자리를 크게 옮길 때(8px 이상) `onRelocate(move)` 로 방향·거리를 알린다. 이동 표정을 붙이는 자리는 §5-1.

### 4-1-1. 텍스트·버튼 충돌 회피 (`lib/cheki/avoid.ts`)

- 매 프레임 DOM 을 읽지 않는다. **마운트 · 리사이즈 · 스크롤 종료(150ms 디바운스) · 화면 전환(`layoutKey`) · 체키 이벤트** 때만 `button, a, h1, h2, h3, p, [data-cheki-avoid]` 의 `getBoundingClientRect()` 를 한 번에 읽는다.
- 다른 화면에 가려진 요소는 `elementFromPoint` 로 걸러낸다 (음성 코치 뒤의 요약 화면 글자 등).
- 현재 모서리 자리(anchor)와 겹치면 8px 격자에서 가장 가까운 빈 자리를 찾아 `transform: translate3d()` 로 옮긴다. 머무는 중에는 `transform 350ms ease-out` 으로 쓱 비켜난다.
- 비켜날 곳이 없으면 화면 밖으로 나가지 않고 제자리에 둔다.

### 4-1-2. 호루라기 장면이 운동 중 계속 살아 있게

- `ConnectedCheki` 는 `whistle` 장면의 대기(박자 펀치) 반복을 `holdLoops = 6`(최대)으로 튼다. 약 25초 동안 박자에 맞춰 움직인 뒤 대표 자세로 멈춘다 (유한 반복 규칙 유지).
- `VoiceCoachSession` 은 세트·동작이 시작될 때마다(`startWork`) `workoutStart` 를 다시 보내 호루라기를 처음부터 튼다. 그래서 세트가 길어도 굳은 자세로 남지 않는다.
- 코치 화면이 열려 있는 동안(`keepVisible`)에는 배회의 퇴장·숨김 이동을 하지 않아, 호루라기가 사라졌다 나타나지 않는다.

### 4-2. 이벤트를 보내는 곳

| 화면 순간 | 파일 | 이벤트 |
|---|---|---|
| 화면 진입 (마운트 1회) | `components/homework/MemberHomeworkClient.tsx` | `enter` |
| 음성 코치 시작 (`setVoiceOpen(true)` 직후) | 같은 파일 `openVoiceCoach` | `workoutStart` |
| 통증 부위를 0개 → 1개 이상으로 처음 고를 때 | 같은 파일 `useFeedbackForm` | `painSelected` |
| '아파요 · 질문' 시트의 아파요 탭 | `components/member/WorkoutSheets.tsx` `IssueSheet` | `painSelected` |
| '좀 있다 할게요' (`onLater(snapshot())` 직전) | `app/h/[token]/VoiceCoachSession.tsx` | `postpone` |
| 제출 성공 (`session.finish()` 직후) | `MemberHomeworkClient.tsx` `handleSubmit` | `submitDone` + `seed: homework.id` |

### 4-3. 옛 SVG 연필 → 도트 체키 통일

- `components/member/PencilBuddy.tsx` 의 `PencilBuddy` 는 이제 내부에서 `<Cheki scene="idle" />` 를 그리는 얇은 래퍼다. 호출부(`EntryScreens`, `MemberHomeworkClient`, `WorkoutSheets`)는 그대로 두고, `size`(px)를 32×44 무대의 정수배로 바꿔 그린다.
- 첫 인사 문구도 `저는 연필 도우미 버디예요` → `저는 체키예요` 로 맞췄다. 한 화면에 옛 SVG 연필과 도트 체키가 섞이지 않는다.

### 4-4. 음성 코치 고정 멘트 오디오 (`lib/voice-coach/cue-audio.ts`)

- 카운트(`public/audio/counts/*.wav`)는 기존처럼 `AudioBuffer` 로 0ms 재생한다.
- 고정 안내 멘트도 사전 녹음한다 (`public/audio/cues/*.wav`): `반대쪽 오른쪽 준비하세요`, `휴식 10~90초입니다`, `3·2·1`, `자세 유지`, `천천히 호흡`.
- `scripts/generate-cue-audio.py` (edge-tts `ko-KR-SunHiNeural` → 16kHz mono WAV, 앞뒤 무음 제거)로 다시 만들 수 있다.
- 재생은 `AudioContext` → `AudioBufferSourceNode` 다. 고정 문장이 아니면(원장님이 고른 동적 코칭 태그·동작 이름) `speechSynthesis` 로 폴백한다.
- `AudioContext` 가 `suspended` 거나 인앱 브라우저가 resume 을 붙잡고 있으면 코치 화면 상단에 **'소리 켜기'** 배너가 뜬다. 탭 한 번으로 `resume()` 하고 카운트·멘트 클립을 다시 받아 즉시 복구한다. `openVoiceCoach` 도 raw `resume()` 대신 2초 타임아웃(`resumeAudioFromGesture`)을 써서, 잠긴 브라우저에서도 코치 화면은 열린다.

### 4-5. 아직 데이터가 없는 이벤트

- `streak`, `missed`: 연속 달성 일수와 연속 밀림 수를 서버에서 계산해 페이지 props로 내려준 뒤 진입 시 보낸다. 지금은 데이터 계약이 없으므로 스키마를 새로 만들지 않는다.

### 실패와 낙관적 처리

- 제출 실패: `outcome.ok === false`이면 이벤트를 보내지 않는다. 체키는 직전 장면을 유지하고, 오류 문구는 지금처럼 화면 텍스트로 보여준다.
- 낙관적 재생은 하지 않는다: "체크!" 장면은 체크 자국을 남기는 축하 장면이라, 실패 후 되돌리면 더 어색하다. 제출 중에는 지금의 로딩 표시를 그대로 쓰고, 성공 응답 직후에 재생한다.
- 캔버스를 쓸 수 없는 환경: `getContext`가 null이면 아무것도 그리지 않는다. 체키는 장식이므로 화면 기능에는 영향이 없다.

### 원장 화면 (2026-12-06 추가)

원장 화면은 회원 화면과 규칙이 다르다. 정보 밀도가 높고 여백이 중요하므로 **화면 모서리를 배회하는 플로팅 체키를 두지 않는다**. 대신 브리핑 카드·안내 배너 **안에** 앉는 인라인 도우미(`components/cheki/ChekiCoach.tsx`) 하나로 'AI 부원장' 역할을 한다.

- 표정은 기존 8장면을 그대로 쓴다(새 장면 없음). 대사·표정 선택은 순수 함수 `lib/cheki/trainer.ts` 가 한다.
- 캔버스는 2배(64×88), 7fps, `holdLoops` 1회 — 원장 화면에서는 한 번만 움직이고 대표 자세로 멈춘다.
- 대사는 한 줄(`TRAINER_CUE_MAX_LENGTH = 40자`)이며, 강조는 테두리(`ring-line-strong`)로만 하고 빨강은 쓰지 않는다.

| 화면 | 함수 | 상황 → 표정 | 예시 대사 |
|---|---|---|---|
| 오늘 대시보드(수업 전 3초 브리핑) | `dashboardCue()` | 통증 회원 → `bandage`, 케어 큐 → `suspicious`, 모두 마무리 → `check`, 평온 → `idle` | "오늘 먼저 챙겨볼 회원 2명 있어요" |
| 회원 목록(재등록 안내 배너) | `memberListCue()` | 잔여 4회 이하 회원 → `suspicious`, 순항 → `cool` | "재등록 상담할 회원 2명 · 잔여 4회 이하예요" |
| 숙제 출제(인라인 도우미) | `homeworkCue()` | 저장 중 → `suspicious`, 준비 완료 → `check`, 대기 → `idle` | "잠깐만요, 숙제를 만드는 중이에요" |

우선순위: 통증 > 케어 큐 > 수업 없음 > 모두 마무리 > 남은 수업. 숫자는 화면(서버 컴포넌트·클라이언트 상태)에서 계산해 넘기고, 체키는 문구만 고른다.

QA 미리보기(공개, 로그인 불필요): `/demo/cheki-trainer` — 세 자리에서의 표정·대사와 카톡 공유 모달 리액션을 샘플 데이터로 보여준다.

## 5. 새 장면 추가 절차

1. `types.ts`의 `CHEKI_SCENES`에 키를 추가한다.
2. 소품이 있으면 `sprite.ts`에 그리기 함수를 추가한다.
3. `scenes.ts`에 `SceneDef`를 작성한다. 앞 8프레임은 공통 주머니 구간을 쓰고, 고유 모션은 기존 장면과 겹치지 않게 한다.
4. 앱 이벤트가 필요하면 `triggers.ts`의 `ChekiEventSchema`와 `sceneForEvent`에 추가한다.
5. `/demo/cheki`에서 확인하고 `npm run verify`를 돌린다.

### 5-1. 이동/회피 중 표정 연결 위치 (나중에 추가할 자리)

지금은 체키가 회피로 올라가거나 내려가도 장면이 바뀌지 않는다. 이동 자체가 연출이라서다. "올라갈 때 당황한 표정(`flustered`)" 같은 장면을 붙일 때는 이 세 곳만 건드린다.

- **감지** — `lib/cheki/move.ts` 의 `classifyMove(prev, next)`. `FloatingCheki` 가 충돌 회피로 자리를 다시 잴 때마다 이전·다음 오프셋을 비교해 8px 이상 움직였을 때만 `{ direction: "up" | "down" | "side", dx, dy, distance }` 를 만든다. 매 프레임이 아니라 측정 때(마운트·리사이즈·스크롤 종료·화면 전환·이벤트)만 불린다.
- **전달** — `FloatingCheki` 의 선택 prop `onRelocate?: (move: ChekiMove) => void`. 지금은 아무도 넘기지 않아 동작이 그대로다. `/demo/cheki-float` 가 이 콜백으로 마지막 이동(`move up · dx 0 · dy -24`)을 보여 준다.
- **장면 고르기** — `triggers.ts` 의 `SCENE_FOR_MOVE` 에 방향 → 장면을 매핑하고(지금은 빈 객체), 받는 쪽에서 `sceneForMove(move.direction)` 로 골라 `useChekiStore.getState().play(scene)` 로 튼다. 장면 자체는 §5 1~3으로 만든다.

## 6. 검증

- 로컬 검증됨: `node --test tests/cheki.test.mjs tests/voice-cue-audio.test.mjs` (배회·회피·고정 멘트 18개 통과), `tsc --noEmit`, `eslint` 오류 0
- 브라우저 확인(headless Chromium, 390×844):
  - `/h/demo` 요약·코치·운동 화면에서 옛 SVG 연필 0개, 도트 캔버스만 보임
  - 음성 코치(`z-50`) 위에서 호루라기 체키가 보이고, 5초 뒤에도 사라지지 않음 (`keepVisible`)
  - 코치 하단 버튼·요약 카드 텍스트와 겹침 0건 — 회피 이동이 빈 여백으로 옮김
  - 고정 멘트 wav 15종 모두 200 응답, 휴식 시작 시 `AudioBufferSource` 로 `rest-30` 재생 확인
  - 오디오 잠금 배너·'소리 켜기' 복구 동작 확인
- 남은 확인: 실기기(iOS·안드로이드) 카카오톡 인앱 브라우저에서 재생, 동작 줄이기 설정, 저사양 기기 프레임 유지
