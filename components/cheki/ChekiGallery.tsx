"use client";

import { useState } from "react";
import { SCENES } from "@/lib/cheki/scenes";
import { CHEKI_SCENES, type ChekiScene } from "@/lib/cheki/types";
import { Cheki } from "./Cheki";

/** 개발·QA 용 장면 미리보기. 실제 화면에서는 ConnectedCheki 를 쓴다 */
export function ChekiGallery() {
  const [scene, setScene] = useState<ChekiScene>("suspicious");
  const [playKey, setPlayKey] = useState<number>(0);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-6 px-5 py-10">
      <div className="rounded-[var(--ds-radius-lg)] border border-[var(--ds-border)] bg-[var(--ds-bg-subtle)] p-4">
        <Cheki scene={scene} scale={6} holdLoops={3} playKey={playKey} />
      </div>
      <button
        type="button"
        onClick={() => setPlayKey((k) => k + 1)}
        className="h-11 rounded-[var(--ds-radius-sm)] border border-[var(--ds-border-strong)] px-5 text-sm text-[var(--ds-text)]"
      >
        다시 보기
      </button>
      <ul className="grid w-full grid-cols-2 gap-2">
        {CHEKI_SCENES.map((key) => {
          const active = key === scene;
          return (
            <li key={key}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setScene(key);
                  setPlayKey((k) => k + 1);
                }}
                className={
                  active
                    ? "w-full rounded-[var(--ds-radius-sm)] border border-[var(--ds-brand)] bg-[var(--ds-brand-subtle)] px-3 py-2 text-left"
                    : "w-full rounded-[var(--ds-radius-sm)] border border-[var(--ds-border)] px-3 py-2 text-left"
                }
              >
                <span className="block text-sm text-[var(--ds-text)]">{SCENES[key].name}</span>
                <span className="block text-xs text-[var(--ds-text-tertiary)]">{SCENES[key].moment}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
