"use client";

import { useEffect, useState } from "react";

import { Checky } from "@/components/checky/Checky";
import { CheckyLockup, CheckyMark } from "@/components/checky/CheckyMark";
import { checkyBus } from "@/lib/checky/bus";
import { CHECKY_STATES, type CheckyState } from "@/lib/checky/states";

const STATE_INFO: Record<CheckyState, { name: string; when: string }> = {
  idle: { name: "가만히", when: "구역에 도착했을 때 · 숨쉬기, 3~6초 무작위 깜빡임, 가끔 손가락 꼼지락" },
  walk: { name: "걷기", when: "8~20초마다 다른 구역으로, 화면 이동 직후 · 다리 교차, 몸 2.5° 기울임" },
  peek: { name: "빼꼼", when: "도착 후 무작위 · 회원 화면 하단 모서리 · 눈만 좌우로" },
  nudge: { name: "째려보기", when: "25초 동안 입력이 없을 때, 몸통을 탭했을 때 · 팔짱 끼고 발 구르기" },
  cheer: { name: "환호", when: "숙제 출제 완료·회원 기록 제출 완료 · 점프 + 코발트 체크" },
  think: { name: "생각", when: "로딩·스켈레톤이 보일 때 · 턱 괴고 허공에 점 톡톡" },
  stretch: { name: "기지개", when: "다른 탭에서 돌아왔을 때, 도착 후 무작위" },
  rest: { name: "뻗기", when: "도착 후 무작위(원장님 화면에서만) · 납작하게 누움" },
};

const CYCLE_MS = 7000;
const LOGO_SIZES = [16, 24, 32, 48, 128] as const;
const CHARACTER_SIZES = [24, 48, 64, 120] as const;

export function CheckyGallery() {
  const [index, setIndex] = useState(0);
  const [roaming, setRoaming] = useState(false);
  const current = CHECKY_STATES[index % CHECKY_STATES.length];

  useEffect(() => {
    const timer = window.setTimeout(() => setIndex((value) => value + 1), CYCLE_MS);
    return () => window.clearTimeout(timer);
  }, [index]);

  useEffect(() => {
    checkyBus.emit({ type: "layer", on: roaming });
  }, [roaming]);
  useEffect(() => () => checkyBus.emit({ type: "layer", on: false }), []);

  return (
    <main className="mx-auto w-full max-w-5xl px-5 pb-24 pt-8 text-ink">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <CheckyLockup size={32} textClassName="text-2xl" />
        <button
          type="button"
          onClick={() => setRoaming((value) => !value)}
          aria-pressed={roaming}
          className={roaming ? "ds-btn-primary h-11 px-5" : "ds-btn-secondary h-11 px-5"}
        >
          {roaming ? "배회 레이어 끄기" : "배회 레이어 켜기"}
        </button>
      </header>
      <p className="mt-3 text-sm text-ink-tertiary">
        내부 확인용 페이지입니다(검색 노출 차단). 동작을 줄이기(reduced motion)를 켜면 멈춘 한 장면과 0.2초 페이드만 보입니다.
      </p>

      <section className="ds-card mt-6 flex flex-col items-center gap-3 p-6 sm:flex-row sm:gap-8">
        <Checky state={current} size={120} label={`체키: ${STATE_INFO[current].name}`} />
        <div className="text-center sm:text-left">
          <p className="ds-eyebrow">7초마다 다음 동작</p>
          <p className="mt-1 text-2xl font-bold">
            {STATE_INFO[current].name} <span className="text-base font-semibold text-ink-tertiary">{current}</span>
          </p>
          <p className="mt-1 text-sm text-ink-secondary">{STATE_INFO[current].when}</p>
        </div>
      </section>

      <h2 className="ds-section-title mt-10">8가지 동작</h2>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {CHECKY_STATES.map((state) => (
          <li key={state} className="ds-card flex min-w-0 flex-col items-center gap-2 p-4" data-checky-card>
            <Checky state={state} size={96} label={`체키: ${STATE_INFO[state].name}`} />
            <p className="text-base font-bold">
              {STATE_INFO[state].name} <span className="text-xs font-semibold text-ink-tertiary">{state}</span>
            </p>
            <p className="text-center text-xs leading-snug text-ink-tertiary">{STATE_INFO[state].when}</p>
          </li>
        ))}
      </ul>

      <h2 className="ds-section-title mt-10">캐릭터 크기 (24 · 48 · 64 · 120px)</h2>
      <div className="ds-card mt-4 flex flex-wrap items-end gap-8 p-6">
        {CHARACTER_SIZES.map((size) => (
          <figure key={size} className="flex flex-col items-center gap-2">
            <Checky state="idle" size={size} />
            <figcaption className="text-xs text-ink-tertiary">{size}px</figcaption>
          </figure>
        ))}
      </div>

      <h2 className="ds-section-title mt-10">로고 (16 · 24 · 32 · 48 · 128px)</h2>
      <div className="ds-card mt-4 divide-y divide-line">
        {(["duo", "mono", "current"] as const).map((tone) => (
          <div
            key={tone}
            className={
              tone === "current"
                ? "flex flex-wrap items-end gap-8 bg-brand p-6 text-white"
                : "flex flex-wrap items-end gap-8 p-6"
            }
          >
            <span className="w-24 text-xs font-semibold opacity-70">
              {tone === "duo" ? "2색" : tone === "mono" ? "단색(잉크)" : "currentColor"}
            </span>
            {LOGO_SIZES.map((size) => (
              <figure key={size} className="flex flex-col items-center gap-2">
                <CheckyMark size={size} tone={tone} />
                <figcaption className="text-xs opacity-70">{size}</figcaption>
              </figure>
            ))}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-10 p-6">
          <CheckyLockup size={28} textClassName="text-xl" />
          <CheckyLockup size={28} tone="mono" textClassName="text-xl" />
        </div>
      </div>
    </main>
  );
}
