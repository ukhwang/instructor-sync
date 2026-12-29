import { usableMediaUrl } from "@/lib/media-license";
import type { DemoPickItem } from "@/lib/demo-pick";

import { findDemoExerciseMeta, tempoSecondsForExercise } from "./demo-exercise-meta";
import { getAllExercises, normalizeQuery, toPickerItem, type MasterExercise } from "./master-db";

/* ────────────────────────────────────────────────────────────
 * 체험 모드: 주소로 넘어온 '원장이 고른 운동'을 운동 카탈로그에서 다시 찾는다.
 * master-db(재활 34종 + 헬스 DB)와 데모 메타(free-exercise-db 에서 옮긴 동작)에 있는 이름만 받는다.
 * 순수 함수(네트워크·DB·저장소 없음).
 * ──────────────────────────────────────────────────────────── */

let nameIndex: Map<string, MasterExercise> | null = null;

function index(): Map<string, MasterExercise> {
  if (nameIndex) return nameIndex;
  const map = new Map<string, MasterExercise>();
  for (const item of getAllExercises()) {
    const names = [item.rehab?.name, item.nameKo, item.nameEn, ...item.aliases];
    for (const name of names) {
      if (!name) continue;
      const key = normalizeQuery(name);
      // 같은 이름이면 먼저 나온 항목(재활 우선)을 쓴다.
      if (key && !map.has(key)) map.set(key, item);
    }
  }
  nameIndex = map;
  return map;
}

export function findCatalogExerciseByName(name: string | null | undefined): MasterExercise | undefined {
  const text = (name ?? "").trim();
  if (!text) return undefined;
  const map = index();
  const stripped = text.replace(/\s*\([^)]*\)\s*$/, "");
  return map.get(normalizeQuery(text)) ?? map.get(normalizeQuery(stripped));
}

export interface ResolvedDemoPick {
  name: string;
  sets: number;
  reps: string;
  restSec: number;
  cue: string;
  gifUrl: string | null;
  posterUrl: string | null;
  /** 템포 3티어에 있는 동작이면 그 값, 없으면 undefined(회원 링크에서 보통 4초로 돈다) */
  secondsPerRep: number | undefined;
  catalogId: string | null;
}

const DEFAULT_CUE = "통증 없는 범위에서 천천히, 호흡을 멈추지 마세요";

/** 카탈로그에 없는 이름은 버린다. 세트·횟수는 원장이 고른 값 그대로 쓴다. */
export function resolveDemoPicks(items: ReadonlyArray<DemoPickItem>): ResolvedDemoPick[] {
  const out: ResolvedDemoPick[] = [];
  for (const item of items) {
    const master = findCatalogExerciseByName(item.name);
    const meta = master ? null : findDemoExerciseMeta(item.name);
    if (!master && !meta) continue;
    const picker = master ? toPickerItem(master) : null;
    const restSec = Math.min(120, Math.max(10, picker?.defaultRestSec ?? 30));
    out.push({
      name: item.name,
      sets: item.sets,
      reps: item.reps,
      restSec,
      cue: picker?.defaultCue?.trim() || DEFAULT_CUE,
      gifUrl: usableMediaUrl(master?.gifUrl),
      posterUrl: usableMediaUrl(master?.posterUrl),
      secondsPerRep:
        tempoSecondsForExercise(item.name) ??
        (master ? tempoSecondsForExercise(master.nameKo) ?? undefined : undefined) ??
        undefined,
      catalogId: master?.id ?? null,
    });
  }
  return out;
}
