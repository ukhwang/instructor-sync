import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import path from "node:path";

import { loadModule } from "./load-module.mjs";

const ROOT = process.cwd();
const FORBIDDEN_MEDICAL_WORDS = ["진단", "치료", "디스크"];

const TARGET_FILES = [
  "lib/discomfort/body-maps.ts",
  "components/discomfort/BodyDiscomfortMap.tsx",
  "components/discomfort/DiscomfortPicker.tsx",
  "components/member/WorkoutSheets.tsx",
  "components/homework/MemberHomeworkClient.tsx",
  "components/review/ReviewQueueSection.tsx",
  "components/briefing/SessionBriefingCard.tsx",
  "components/dashboard/UrgentBanner.tsx",
  "components/demo/DemoScheduleScreen.tsx",
  "app/app/page.tsx",
  "app/app/session/[memberId]/page.tsx",
  "lib/briefing/types.ts",
  "lib/briefing/rules.ts",
  "lib/briefing/source.ts",
  "lib/loop-types.ts",
  "lib/loop-schemas.ts",
  "lib/loop-server.ts",
  "lib/member-link-schemas.ts",
  "lib/schedule-schemas.ts",
  "lib/schedule-board.ts",
  "lib/schedule-server.ts",
  "lib/demo-loop.ts",
  "lib/demo-seed.ts",
  "app/actions/loop.ts",
  "app/actions/member-link.ts",
];

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/.*$/gm, "$1");
}

test("신규·수정 파일에 의료법 금지어(진단·치료·디스크)가 0건이다", () => {
  const hits = [];
  for (const rel of TARGET_FILES) {
    const raw = readFileSync(path.join(ROOT, rel), "utf8");
    const cleaned = stripComments(raw);
    for (const word of FORBIDDEN_MEDICAL_WORDS) {
      if (cleaned.includes(word)) {
        hits.push(`${rel}: ${word}`);
      }
    }
  }
  assert.deepEqual(hits, [], `금지어 검출: ${hits.join(", ")}`);
});

test("인라인 SVG 도면 파일에 외부 URL 및 script 태그가 0건이다", () => {
  for (const rel of [
    "lib/discomfort/body-maps.ts",
    "components/discomfort/BodyDiscomfortMap.tsx",
    "components/discomfort/DiscomfortPicker.tsx",
  ]) {
    const cleaned = stripComments(readFileSync(path.join(ROOT, rel), "utf8"))
      .replaceAll('xmlns="http://www.w3.org/2000/svg"', "");
    assert.equal(/https?:\/\//i.test(cleaned), false, `${rel} 에 외부 URL 발견`);
    assert.equal(/<script\b/i.test(cleaned), false, `${rel} 에 script 태그 발견`);
    assert.equal(/<image\b/i.test(cleaned), false, `${rel} 에 image 태그 발견`);
  }
});

test("reviewPriority 및 sortReviewWorkouts가 Red(tingle) → Yellow(sharp) → Normal(tight/normal) → Done 순으로 정렬한다", () => {
  const { reviewPriority, sortReviewWorkouts } = loadModule("lib/loop-types.ts");
  const base = {
    memberId: "m1",
    memberName: "회원",
    performedOn: "2026-12-30",
    kind: "home",
    feel: "good",
    memberNote: null,
    trainerComment: null,
    reviewed: false,
    items: [],
    alerts: [],
  };
  const doneItem = { ...base, workoutId: "done", reviewed: true };
  const normalTight = {
    ...base,
    workoutId: "tight",
    discomfortReport: {
      version: 1,
      entries: [
        {
          view: "back_lumbar_pelvis",
          zone_id: "glute_right",
          body_part_id: "glute",
          side: "R",
          symptom: "tight",
          pain_score: 3,
          score_source: "mapped",
          custom_area: null,
          homework_item_id: null,
          exercise_id: null,
          exercise_name: "글루트 브릿지",
          source: "survey",
        },
      ],
    },
  };
  const yellowSharp = {
    ...base,
    workoutId: "sharp",
    feel: "uneasy",
    alerts: [{ id: "a-s", reason: "sharp_discomfort", ackedAt: null }],
    discomfortReport: {
      version: 1,
      entries: [
        {
          view: "back_neck_shoulder",
          zone_id: "neck_trap_right",
          body_part_id: "trapezius",
          side: "R",
          symptom: "sharp",
          pain_score: 6,
          score_source: "mapped",
          custom_area: null,
          homework_item_id: null,
          exercise_id: null,
          exercise_name: "엎드려 Y-레이즈",
          source: "survey",
        },
      ],
    },
  };
  const redTingle = {
    ...base,
    workoutId: "tingle",
    feel: "hurt",
    alerts: [{ id: "a-n", reason: "numbness", ackedAt: null }],
    discomfortReport: {
      version: 1,
      entries: [
        {
          view: "back_lumbar_pelvis",
          zone_id: "lumbar_right",
          body_part_id: "lower_back",
          side: "R",
          symptom: "tingle",
          pain_score: 8,
          score_source: "mapped",
          custom_area: null,
          homework_item_id: null,
          exercise_id: null,
          exercise_name: "버드독",
          source: "live",
        },
      ],
    },
  };

  assert.equal(reviewPriority(redTingle), "alert");
  assert.equal(reviewPriority(yellowSharp), "pain");
  assert.equal(reviewPriority(normalTight), "normal");
  assert.equal(reviewPriority(doneItem), "done");

  const sorted = sortReviewWorkouts([doneItem, normalTight, yellowSharp, redTingle]);
  assert.deepEqual(sorted.map((item) => item.workoutId), ["tingle", "sharp", "tight", "done"]);
});

test("briefing rules가 tingle=Danger, sharp=Caution, tight=Safe 및 첫마디 자동 인용을 반환한다", () => {
  const { assessRisk, buildBriefing, buildOpeningLine } = loadModule("lib/briefing/rules.ts");
  const makeFeedback = (symptom, zoneId, bodyPartId, exerciseName) => ({
    submittedAt: "2026-12-30T10:00:00+09:00",
    completedSets: 3,
    prescribedSets: 3,
    feel: symptom === "tingle" ? "hurt" : symptom === "sharp" ? "okay" : "good",
    painAreas: [],
    painScore: symptom === "tingle" ? 8 : symptom === "sharp" ? 6 : 3,
    voiceMemo: null,
    discomfortReport: {
      version: 1,
      entries: [
        {
          view: "back_lumbar_pelvis",
          zone_id: zoneId,
          body_part_id: bodyPartId,
          side: "R",
          symptom,
          pain_score: symptom === "tingle" ? 8 : symptom === "sharp" ? 6 : 3,
          score_source: "mapped",
          custom_area: null,
          homework_item_id: null,
          exercise_id: null,
          exercise_name: exerciseName,
          source: "live",
        },
      ],
    },
  });

  const tingleFb = makeFeedback("tingle", "lumbar_right", "lower_back", "버드독");
  const tingleRisk = assessRisk(tingleFb);
  assert.equal(tingleRisk.level, "Danger");
  assert.ok(tingleRisk.reasons.some((r) => r.includes("전문가/병원 확인 권장")));
  assert.ok(buildOpeningLine("김선영", tingleFb).includes("버드독"));
  assert.ok(buildOpeningLine("김선영", tingleFb).includes("허리 오른쪽"));

  const sharpFb = makeFeedback("sharp", "lumbar_right", "lower_back", "글루트 브릿지");
  const sharpRisk = assessRisk(sharpFb);
  assert.equal(sharpRisk.level, "Caution");
  assert.ok(sharpRisk.reasons.some((r) => r.includes("시큰·걸림")));

  const tightFb = makeFeedback("tight", "glute_right", "glute", "클램쉘");
  assert.equal(assessRisk(tightFb).level, "Safe");

  const briefing = buildBriefing({
    memberId: "m1",
    memberName: "김선영",
    feedback: sharpFb,
    now: new Date("2026-12-30T11:00:00+09:00"),
    source: "live",
  });
  assert.equal(briefing.checkpoint.discomfortReport?.entries.length, 1);
  for (const word of FORBIDDEN_MEDICAL_WORDS) {
    assert.equal(JSON.stringify(briefing).includes(word), false);
  }
});
