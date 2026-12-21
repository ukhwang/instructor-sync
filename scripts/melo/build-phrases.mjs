// 음성 코치가 말하는 문장 목록을 만든다 → scripts/melo/phrases.json + lib/voice-coach/phrase-clips.ts
// MeloTTS(MIT) 워크플로(.github/workflows/melo-samples.yml)가 phrases.json 을 읽어 wav 를 만든다.
// 실행: node scripts/melo/build-phrases.mjs
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { loadModule } from "../../tests/load-module.mjs";

const mdb = loadModule("lib/exercises/master-db.ts");
const media = loadModule("lib/exercise-media.ts");
const meta = loadModule("lib/exercises/demo-exercise-meta.ts");
const coaching = loadModule("lib/voice-coach/coaching-cues.ts");

const strip = (name) => name.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
const norm = (text) =>
  text.replace(/[()（）]/g, " ").replace(/\s+/g, " ").trim().replace(/[.!?]+$/g, "").trim();
// Melo 가 영문·기호를 어색하게 읽지 않게 말할 문장만 고친다.
const speakable = (text) =>
  text
    .replace(/(\d+)\s*cm/gi, "$1센티")
    .replace(/Y-/g, "와이 ")
    .replace(/Y(?=[가-힣])/g, "와이 ")
    .replace(/T(?=[가-힣])/g, "티 ")
    .replace(/W(?=[가-힣])/g, "더블유 ")
    .replace(/빅3/g, "빅 쓰리")
    .replace(/&/g, " 앤 ")
    .replace(/\+/g, " ")
    .replace(/-/g, " ")
    .replace(/[/·]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const COUNT_WORDS = ["하나", "둘", "셋", "넷", "다섯", "여섯", "일곱", "여덟", "아홉", "열",
  "열하나", "열둘", "열셋", "열넷", "열다섯", "열여섯", "열일곱", "열여덟", "열아홉", "스물"];
const clips = [];
COUNT_WORDS.forEach((word, i) => clips.push({ dir: "counts", key: String(i + 1).padStart(2, "0"), speak: word, speed: 1.1 }));
[["30", "서른"], ["40", "마흔"], ["50", "쉰"]].forEach(([key, word]) => clips.push({ dir: "counts", key, speak: word, speed: 1.1 }));

const fixed = [
  ["prepare-right", "반대쪽, 오른쪽 준비하세요"],
  ["countdown-3", "셋"], ["countdown-2", "둘"], ["countdown-1", "하나"],
  ["cue-posture", "자세 유지"], ["cue-breath", "천천히 호흡"],
  ["next-generic", "다음 동작입니다"],
];
for (const sec of [5, 10, 15, 20, 25, 30, 40, 45, 60, 90]) fixed.push([`rest-${sec}`, `휴식 ${sec}초입니다`]);
for (const sec of [10, 20, 30, 40, 50]) fixed.push([`left-${sec}`, `${sec}초 남았습니다`]);
for (const [key, speak] of fixed) clips.push({ dir: "cues", key, speak, speed: 1.0 });

// 동적 문장: 동작 이름, "다음은 OO입니다", 운동 DB 코칭 태그
const names = new Set(["버드독", "데드버그", "글루트 브릿지", "덤벨 고블릿스쿼트", "기본 푸시업", "월 슬라이드",
  "엎드려 Y-레이즈", "미니 스쿼트", "사이드 라잉 클램쉘", "햄스트링 스트레칭", "플랭크", "런지"]);
const tags = new Set();
for (const x of mdb.getAllExercises()) {
  if (x.rehab?.name) names.add(strip(x.rehab.name));
  for (const t of media.getExerciseCoachingTags(x.rehab?.name ?? x.nameKo)) tags.add(t);
}
for (const m of meta.DEMO_EXERCISE_META) names.add(strip(m.name));

const phrases = {};
const addPhrase = (text) => {
  const n = norm(text);
  if (!n || phrases[n]) return;
  const key = "p-" + createHash("sha1").update(n).digest("hex").slice(0, 10);
  phrases[n] = key;
  clips.push({ dir: "cues", key, speak: speakable(n), speed: 1.0 });
};
for (const name of names) {
  addPhrase(name);
  addPhrase(`다음은 ${name}입니다`);
}
for (const tag of tags) addPhrase(tag);

// 원장이 카탈로그에서 고른 동작: 코칭 멘트 전부 + 집에서 자주 쓰는 동작 이름(맨몸·덤벨 위주)
// "다음은 OO입니다"는 만들지 않고 "다음 동작입니다" + 이름 클립으로 말한다.
const GYM = /바벨|케이블|머신|스미스|레버|EZ|트랩바|랜드마인|케틀벨|올림픽|해머|스레드|시티드 로우|T바|슬레드|로프|트랙|바이크|로잉|스키|사이클|러닝|점프|버피|박스|플라이오|메디신|볼 슬램|트위스트|트라이셉스 딥/;
const HOME = /스쿼트|런지|브릿지|플랭크|푸시업|스트레칭|데드리프트|크런치|레이즈|컬|프레스|로우|클램|버드|데드버그|싯업|힙|카프|스텝업|월|브레이크|Y|T|W/;
for (const x of mdb.getAllExercises()) {
  const picker = mdb.toPickerItem(x);
  for (const cue of coaching.resolveCoachingCues(picker.defaultCue, media.getExerciseCoachingTags(picker.name))) addPhrase(cue);
  const name = strip(picker.name);
  if (GYM.test(name) || !HOME.test(name)) continue;
  if (/^(밴드|파트너|어시스트|캡틴|캠버드|체인|웨이티드|저항)|v2|→/.test(name) || name.length > 14) continue;
  addPhrase(name);
}

writeFileSync("scripts/melo/phrases.json", JSON.stringify(clips, null, 1) + "\n");
const body = Object.entries(phrases)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([text, key]) => `  ${JSON.stringify(text)}: ${JSON.stringify(key)},`)
  .join("\n");
writeFileSync(
  "lib/voice-coach/phrase-clips.ts",
  `/**\n * 자동 생성 — scripts/melo/build-phrases.mjs 가 만든다. 직접 고치지 않는다.\n * 동작 이름·"다음은 OO입니다"·운동 DB 코칭 태그 → public/audio/cues/<key>.wav (MeloTTS)\n */\nexport const PHRASE_CLIPS: Readonly<Record<string, string>> = {\n${body}\n};\n`,
);
console.log("clips", clips.length, "phrases", Object.keys(phrases).length, "names", names.size, "tags", tags.size);
console.log([...Object.values(clips)].filter((c) => /[A-Za-z]/.test(c.speak)).map((c) => c.speak).join(" | "));
