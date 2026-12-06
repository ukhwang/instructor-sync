"use client";

import { useRef, useState } from "react";
import { Cheki } from "@/components/cheki/Cheki";
import { cn } from "@/lib/utils";

const TABS = ["원장 10초 출제", "회원 10초 수행", "수업 전 3초 브리핑"] as const;

const ASSIGN = [
  { name: "스쿼트", dose: "3세트 × 12회", note: "무릎 90도까지만, 통증 있으면 중단" },
  { name: "플랭크", dose: "40초 × 2", note: "허리 꺾이지 않게" },
  { name: "힙 브리지", dose: "15회 × 2", note: null },
] as const;

const MEMBER_ROWS = [
  { name: "스쿼트", dose: "3세트 × 12회", done: true },
  { name: "플랭크", dose: "40초 × 2", done: true },
  { name: "힙 브리지", dose: "15회 × 2", done: false },
] as const;

const BRIEFING = [
  "무릎 통증 1회 보고 · 오른쪽",
  "플랭크는 두 번 모두 마무리",
  "메모: “계단 내려갈 때 불편해요”",
] as const;

const PLAN = [
  { name: "스쿼트", value: "깊이 −20%" },
  { name: "플랭크", value: "그대로 유지" },
  { name: "힙 브리지", value: "15회 × 2 추가" },
] as const;

const PANEL =
  "absolute inset-x-0 bottom-0 top-[38px] flex flex-col overflow-hidden px-3.5 pt-1.5 transition-[opacity,transform] duration-[420ms] ease-[cubic-bezier(0.22,0.61,0.36,1)]";

const APP_BTN =
  "flex h-8 items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] text-[12px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(37,99,235,0.8)]";

/** 세 화면 폰 목업 — 탭을 누르면 화면과 체키 표정이 바뀐다. */
export function PhoneShowcase() {
  const [active, setActive] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const select = (index: number) => {
    const next = (index + TABS.length) % TABS.length;
    setActive(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <section id="landing-preview" className="scroll-mt-16 bg-white px-[22px] py-[86px] sm:px-7 lg:py-[120px]">
      <div className="mx-auto max-w-[980px] lg:grid lg:grid-cols-[1fr_auto] lg:items-center lg:gap-14">
        <div className="min-w-0">
          <div className="mx-auto max-w-[22em] text-center lg:mx-0 lg:max-w-[470px] lg:text-left">
            <p className="text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#8E8E93]">Tap to try</p>
            <h2 className="mx-auto mt-3.5 text-[clamp(25px,6.6vw,46px)] font-extrabold leading-[1.2] tracking-[-0.05em] break-keep lg:mx-0">
              세 화면이
              <br />
              하나의 링크로 이어집니다.
            </h2>
            <p className="mx-auto mt-2.5 max-w-[24em] text-[14px] font-medium leading-[1.58] break-keep text-[#6E6E73] lg:mx-0">
              원장님은 10초로 출제하고, 회원은 10초로 남깁니다. 남은 기록은 다음 수업의 첫 문장이 됩니다.
            </p>
          </div>

          <div className="mt-6 lg:mt-[26px]">
            <div
              role="tablist"
              aria-label="화면 미리보기"
              className="mx-auto flex max-w-[390px] gap-[3px] overflow-hidden rounded-full bg-[#F5F5F7] p-1 lg:mx-0 lg:max-w-[420px]"
            >
              {TABS.map((label, index) => (
                <button
                  key={label}
                  ref={(el) => {
                    tabRefs.current[index] = el;
                  }}
                  id={`landing-tab-${index}`}
                  type="button"
                  role="tab"
                  aria-selected={active === index}
                  aria-controls={`landing-panel-${index}`}
                  tabIndex={active === index ? 0 : -1}
                  onClick={() => setActive(index)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowRight") {
                      event.preventDefault();
                      select(index + 1);
                    } else if (event.key === "ArrowLeft") {
                      event.preventDefault();
                      select(index - 1);
                    }
                  }}
                  className={cn(
                    "h-9 min-w-0 flex-1 whitespace-nowrap rounded-full px-1.5 text-[11px] font-bold tracking-[-0.03em] transition duration-300 sm:text-[12px] lg:text-[13px]",
                    active === index
                      ? "bg-white text-[#111827] shadow-[0_2px_8px_rgba(17,24,39,0.1)]"
                      : "text-[#6E6E73] hover:text-[#111827]",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 flex justify-center lg:mt-0">
          <div className="landing-fade d2 relative aspect-[246/530] w-[min(272px,78vw)] shrink-0 rounded-[42px] bg-[#0B0B0D] p-[9px] shadow-[0_46px_80px_-40px_rgba(17,24,39,0.55),0_4px_14px_rgba(17,24,39,0.1)] ring-1 ring-inset ring-white/15 sm:w-[min(280px,68vw)] lg:w-[280px]">
            <div className="relative h-full w-full overflow-hidden rounded-[34px] bg-white">
              <div aria-hidden className="absolute left-1/2 top-[9px] z-[5] h-[18px] w-16 -translate-x-1/2 rounded-full bg-[#0B0B0D]" />

              <div aria-hidden className="flex h-[38px] items-center justify-between px-[18px] text-[10.5px] font-bold text-[#111827]">
                <span>9:41</span>
                <span className="flex items-center gap-1">
                  <svg width="15" height="10" viewBox="0 0 15 10" fill="none">
                    <rect x="0" y="6" width="2.4" height="4" rx=".7" fill="#111827" />
                    <rect x="4" y="4" width="2.4" height="6" rx=".7" fill="#111827" />
                    <rect x="8" y="2" width="2.4" height="8" rx=".7" fill="#111827" />
                    <rect x="12" y="0" width="2.4" height="10" rx=".7" fill="#111827" />
                  </svg>
                  <svg width="13" height="10" viewBox="0 0 13 10" fill="none">
                    <path d="M6.5 8.6 1 3.3a7.8 7.8 0 0 1 11 0L6.5 8.6Z" fill="#111827" />
                  </svg>
                  <svg width="18" height="9" viewBox="0 0 18 9" fill="none">
                    <rect x=".5" y=".5" width="14" height="8" rx="2.4" stroke="#111827" strokeOpacity=".35" />
                    <rect x="2" y="2" width="9.5" height="5" rx="1.4" fill="#111827" />
                    <path d="M16 3v3a2 2 0 0 0 0-3Z" fill="#111827" fillOpacity=".4" />
                  </svg>
                </span>
              </div>

              {/* 원장 — 숙제 출제 */}
              <div
                id="landing-panel-0"
                role="tabpanel"
                aria-labelledby="landing-tab-0"
                aria-hidden={active !== 0}
                className={cn(
                  PANEL,
                  active === 0 ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none translate-y-2 scale-[0.99] opacity-0",
                )}
              >
                <div className="mb-[11px] flex items-center justify-between">
                  <span className="text-[15px] font-extrabold tracking-[-0.045em]">숙제 출제</span>
                  <span className="rounded-md bg-[#2563EB]/[0.09] px-[6px] py-[3px] font-mono text-[9px] font-semibold tracking-[0.04em] text-[#2563EB]">
                    10초
                  </span>
                </div>

                <div className="flex items-center gap-2 pb-2 pt-1.5">
                  <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full bg-[#111827] text-[11px] font-bold text-white">
                    보
                  </span>
                  <div>
                    <b className="block text-[11.5px] font-bold leading-[1.3]">보인 님</b>
                    <small className="block text-[9.5px] font-semibold text-[#8E8E93]">10회차 · 오늘 19:00</small>
                  </div>
                </div>

                {ASSIGN.map((item) => (
                  <div key={item.name} className="mb-1.5 rounded-xl border border-[#111827]/[0.09] bg-white px-2.5 py-[9px]">
                    <div className="flex items-baseline justify-between gap-2">
                      <b className="text-[12px] font-bold tracking-[-0.03em]">{item.name}</b>
                      <span className="text-[10px] font-semibold tabular-nums text-[#6E6E73]">{item.dose}</span>
                    </div>
                    {item.note ? <p className="mt-[5px] text-[9.5px] font-medium text-[#8E8E93]">{item.note}</p> : null}
                  </div>
                ))}

                <div className="mt-1 rounded-[10px] bg-[#F7F7F9] px-2.5 py-2">
                  <b className="block text-[8.5px] font-bold tracking-[0.04em] text-[#8E8E93]">왜 하는지</b>
                  <span className="block text-[9.5px] font-semibold leading-[1.45] tracking-[-0.03em] text-[#3A3A3C]">
                    계단이 불편해서 무릎 각도를 줄였어요.
                  </span>
                </div>

                <div className="mt-[7px] flex items-center gap-1.5 rounded-[10px] border border-[#111827]/[0.09] px-2.5 py-1.5">
                  <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-[#111827] text-[7.5px] font-bold text-white">
                    보
                  </span>
                  <span className="text-[9.5px] font-semibold text-[#6E6E73]">보인 님에게 카톡 링크</span>
                  <span className="ml-auto text-[9.5px] font-bold text-[#2563EB]">복사</span>
                </div>

                <div className="mt-auto pb-3">
                  <div className="mb-1.5 flex items-end justify-end gap-[5px]">
                    <div className="mb-2 rounded-[11px_11px_3px_11px] bg-[#111827] px-2 py-1.5 text-[9px] font-semibold tracking-[-0.02em] text-white shadow-[0_8px_18px_-10px_rgba(17,24,39,0.7)]">
                      운동 2개만 고르면 끝
                    </div>
                    <Cheki scene="check" scale={2} holdLoops={1} paused={active !== 0} />
                  </div>
                  <div className={APP_BTN}>카카오톡으로 보내기</div>
                </div>
              </div>

              {/* 회원 — 오늘의 숙제 */}
              <div
                id="landing-panel-1"
                role="tabpanel"
                aria-labelledby="landing-tab-1"
                aria-hidden={active !== 1}
                className={cn(
                  PANEL,
                  active === 1 ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none translate-y-2 scale-[0.99] opacity-0",
                )}
              >
                <div className="mb-[11px] flex items-center justify-between">
                  <span className="text-[15px] font-extrabold tracking-[-0.045em]">오늘의 숙제</span>
                  <span className="rounded-md bg-[#2563EB]/[0.09] px-[6px] py-[3px] font-mono text-[9px] font-semibold tracking-[0.04em] text-[#2563EB]">
                    링크
                  </span>
                </div>

                <div className="mb-3 flex items-baseline justify-between">
                  <span className="flex items-baseline gap-[3px]">
                    <b className="text-[20px] font-extrabold tracking-[-0.05em]">2</b>
                    <span className="text-[14px] font-bold text-[#8E8E93]">/3</span>
                  </span>
                  <span className="text-[10px] font-semibold text-[#8E8E93]">오늘 자정까지</span>
                </div>

                {MEMBER_ROWS.map((row) => (
                  <div key={row.name} className="flex items-center gap-[9px] border-b border-[#111827]/[0.09] py-1.5 last-of-type:border-b-0">
                    <span
                      className={cn(
                        "grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border-[1.6px]",
                        row.done ? "border-[#2563EB] bg-[#2563EB]" : "border-[#111827]/[0.16]",
                      )}
                    >
                      {row.done ? (
                        <svg width="9" height="9" viewBox="0 0 10 10" fill="none">
                          <path d="M1.5 5.2 4 7.6 8.6 2.4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : null}
                    </span>
                    <b className="text-[11.5px] font-bold">{row.name}</b>
                    <span className="ml-auto text-[10px] font-semibold text-[#8E8E93]">{row.dose}</span>
                  </div>
                ))}

                <div className="mt-2">
                  <p className="mb-[7px] text-[10px] font-bold tracking-[0.02em] text-[#8E8E93]">오늘 몸 상태</p>
                  <div className="flex gap-1.5">
                    {["없음", "조금", "많이"].map((label) => (
                      <span
                        key={label}
                        className={cn(
                          "grid h-7 flex-1 place-items-center rounded-[9px] border text-[10.5px] font-semibold",
                          label === "조금"
                            ? "border-[#2563EB]/[0.34] bg-[#2563EB]/[0.08] text-[#2563EB]"
                            : "border-[#111827]/[0.09] text-[#6E6E73]",
                        )}
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-2 rounded-[10px] border border-dashed border-[#111827]/[0.16] px-2.5 py-2">
                  <b className="block text-[8.5px] font-bold tracking-[0.04em] text-[#8E8E93]">남긴 메모</b>
                  <span className="block text-[9.5px] font-semibold leading-[1.45] tracking-[-0.03em] text-[#3A3A3C]">
                    “계단 내려갈 때 오른쪽이 불편했어요”
                  </span>
                </div>

                <div className="mt-auto pb-3">
                  <div className="mb-1.5 flex items-end justify-end gap-[5px]">
                    <div className="mb-2 rounded-[11px_11px_3px_11px] bg-[#111827] px-2 py-1.5 text-[9px] font-semibold tracking-[-0.02em] text-white shadow-[0_8px_18px_-10px_rgba(17,24,39,0.7)]">
                      설치 없이, 링크만.
                    </div>
                    <Cheki scene="idle" scale={2} holdLoops={1} paused={active !== 1} />
                  </div>
                  <div className={APP_BTN}>완료하고 남기기</div>
                  <div className="mt-1.5 flex h-8 items-center justify-center rounded-xl bg-[#F5F5F7] text-[12px] font-bold text-[#111827]">
                    오늘은 못 했어요
                  </div>
                </div>
              </div>

              {/* 브리핑 — 수업 전 3초 */}
              <div
                id="landing-panel-2"
                role="tabpanel"
                aria-labelledby="landing-tab-2"
                aria-hidden={active !== 2}
                className={cn(
                  PANEL,
                  active === 2 ? "pointer-events-auto translate-y-0 opacity-100" : "pointer-events-none translate-y-2 scale-[0.99] opacity-0",
                )}
              >
                <div className="mb-[11px] flex items-center justify-between">
                  <span className="text-[15px] font-extrabold tracking-[-0.045em]">수업 전 브리핑</span>
                  <span className="rounded-md bg-[#2563EB]/[0.09] px-[6px] py-[3px] font-mono text-[9px] font-semibold tracking-[0.04em] text-[#2563EB]">
                    3초
                  </span>
                </div>

                <p className="mb-2 text-[9.5px] font-bold tracking-[0.05em] text-[#8E8E93]">지난 7일</p>
                <p className="text-[17px] font-extrabold leading-[1.3] tracking-[-0.05em]">
                  3회 완료 · <span className="text-[#2563EB]">1회</span> 못 함
                </p>

                <div className="mt-3">
                  {BRIEFING.map((line) => (
                    <div
                      key={line}
                      className="flex items-start gap-[7px] border-t border-[#111827]/[0.09] py-1.5 text-[10.5px] font-semibold leading-[1.35] break-keep text-[#6E6E73]"
                    >
                      <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-[#2563EB]" />
                      <span>{line}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-2.5 rounded-xl bg-[#F5F5F7] px-2.5 py-2.5 text-[10.5px] font-semibold leading-[1.5] tracking-[-0.03em] break-keep text-[#2C2C2E]">
                  <b className="mb-1 block text-[9px] font-bold tracking-[0.06em] text-[#8E8E93]">오프닝 멘트</b>
                  “지난주에 무릎이 조금 불편했다고 했죠? 오늘은 스쿼트 깊이만 줄여볼게요.”
                </div>

                <div className="mt-2.5 border-t border-[#111827]/[0.09]">
                  {PLAN.map((row) => (
                    <div key={row.name} className="flex items-center justify-between border-b border-[#111827]/[0.09] py-1">
                      <span className="text-[9.5px] font-semibold text-[#6E6E73]">{row.name}</span>
                      <b className="text-[9.5px] font-bold text-[#2563EB]">{row.value}</b>
                    </div>
                  ))}
                </div>

                <div className="mt-auto pb-3">
                  <div className="mb-1.5 flex items-end justify-end gap-[5px]">
                    <div className="mb-2 rounded-[11px_11px_3px_11px] bg-[#111827] px-2 py-1.5 text-[9px] font-semibold tracking-[-0.02em] text-white shadow-[0_8px_18px_-10px_rgba(17,24,39,0.7)]">
                      말 안 해도 준비 끝.
                    </div>
                    <Cheki scene="bandage" scale={2} holdLoops={1} paused={active !== 2} />
                  </div>
                  <div className={APP_BTN}>수업 시작</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
