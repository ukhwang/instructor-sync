import type { Metadata } from "next";
import Link from "next/link";
import { ChekiMark } from "@/components/cheki/ChekiLogo";
import { LandingHeader } from "@/components/landing/LandingHeader";
import { PhoneShowcase } from "@/components/landing/PhoneShowcase";
import { Reveal } from "@/components/landing/Reveal";
import { Spotlight } from "@/components/landing/Spotlight";
import "./landing.css";

export const metadata: Metadata = {
  title: "운동숙제 — 카톡으로 보내던 운동 숙제, 다음 수업까지",
  description: "수업과 수업 사이 6일, 집에서 한 운동이 다음 수업의 첫 대화가 됩니다. 링크 하나로 보내고, 기록 하나로 이어가는 1인 PT·필라테스 원장님 전용 숙제 루프.",
};

const PEEK = [
  { name: "스쿼트", dose: "3세트 × 12회" },
  { name: "플랭크", dose: "40초 × 2" },
  { name: "힙 브리지", dose: "15회 × 2" },
] as const;

const BENTO_NUMBER = "font-mono text-[11px] font-semibold tracking-[0.08em] text-[#2563EB]";
const BENTO_TITLE = "text-[18px] font-extrabold leading-[1.28] tracking-[-0.045em] break-keep sm:text-xl";
const BENTO_BODY = "text-[13px] font-medium leading-[1.58] break-keep text-[#6E6E73]";
const BENTO_CARD =
  "flex h-full flex-col gap-2 overflow-hidden rounded-[22px] bg-white px-5 pb-5 pt-[22px] shadow-[0_1px_2px_rgba(17,24,39,0.04)] sm:px-6 sm:pt-[26px]";
const KICKER = "text-[11.5px] font-bold uppercase tracking-[0.14em] text-[#8E8E93]";
const CTA_PRIMARY =
  "inline-flex h-[52px] w-[min(340px,100%)] items-center justify-center rounded-full bg-[#2563EB] px-[26px] text-base font-bold tracking-[-0.03em] text-white shadow-[0_16px_32px_-16px_rgba(37,99,235,0.75),0_2px_6px_rgba(37,99,235,0.18)] transition duration-200 hover:bg-[#1D4ED8] active:scale-[0.975] sm:h-[54px] sm:w-auto";

export default function LandingPage() {
  return (
    <div className="landing-root overflow-x-clip bg-white text-[#111827]">
      <a
        href="#landing-main"
        className="sr-only rounded-full bg-[#111827] px-4 py-2 text-sm font-bold text-white focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60]"
      >
        본문으로 건너뛰기
      </a>

      {/* JS 를 끈 환경(크롤러·미리보기)에서도 스크롤 등장 카드가 처음부터 보이게 한다 */}
      <noscript>
        <style>{`.landing-reveal{opacity:1 !important;transform:none !important}`}</style>
      </noscript>

      <LandingHeader />

      <main id="landing-main">
        {/* 1. 히어로 */}
        <section className="relative flex min-h-[100svh] flex-col justify-center overflow-hidden pb-16 pt-[calc(88px+env(safe-area-inset-top))]">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-[-20%] bottom-[-14%] h-[58%] bg-[radial-gradient(58%_62%_at_50%_78%,rgba(37,99,235,0.11),rgba(37,99,235,0.03)_48%,transparent_74%)]"
          />

          <div className="relative z-[2] mx-auto w-full max-w-[1040px] px-[22px] text-center sm:px-7">
            <span className="landing-fade d1 inline-flex h-[30px] max-w-full items-center gap-[7px] rounded-full border border-[#111827]/[0.16] bg-white/70 px-[13px] text-[12.5px] font-semibold tracking-[-0.02em] text-[#3A3A3C] backdrop-blur-[10px]">
              <i aria-hidden className="h-[5px] w-[5px] shrink-0 rounded-full bg-[#2563EB]" />
              1인 PT · 필라테스 원장님 전용
            </span>

            <h1 className="landing-fade d2 mx-auto mt-5 max-w-full text-balance text-[clamp(31px,8.8vw,62px)] font-extrabold leading-[1.16] tracking-[-0.048em] break-keep sm:text-[clamp(40px,7vw,62px)] lg:text-[clamp(52px,5.4vw,74px)] lg:tracking-[-0.052em]">
              <span className="block">카톡으로 보내던 운동 숙제,</span>
              <span className="block">
                <span className="text-[#2563EB]">다음 수업까지</span> 이어집니다.
              </span>
            </h1>

            <p className="landing-fade d3 mx-auto mt-[18px] max-w-[19em] text-[15.5px] font-medium leading-[1.62] tracking-[-0.02em] break-keep text-[#6E6E73] sm:text-base lg:max-w-[24em] lg:text-[17.5px]">
              수업과 수업 사이 6일, 집에서 한 운동이 다음 수업의 첫 대화가 됩니다.
            </p>

            <div className="landing-fade d4 mt-7 flex flex-col items-center gap-3.5 lg:mt-8 lg:flex-row lg:justify-center lg:gap-[18px]">
              <Link href="/login" className={CTA_PRIMARY}>
                강사 시작하기 (2분 완성)
              </Link>
              <Link
                href="/demo"
                className="inline-flex items-center gap-1.5 rounded-lg px-1 py-1.5 text-[15px] font-semibold text-[#2563EB] transition active:translate-y-[2px]"
              >
                로그인 없이 체험하기
                <svg width="13" height="13" viewBox="0 0 13 13" fill="none" aria-hidden>
                  <path d="M2 6.5h8.4M7 3l3.5 3.5L7 10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </Link>
            </div>
          </div>

          <div aria-hidden className="landing-fade d5 relative z-[2] mx-auto mt-[38px] w-[min(320px,86%)] sm:w-[min(360px,80%)] lg:mt-11 lg:w-[460px]">
            <div className="-rotate-[1.6deg] rounded-[22px] border border-[#111827]/[0.05] bg-white px-4 pb-3.5 pt-4 shadow-[0_30px_60px_-34px_rgba(17,24,39,0.5),0_2px_8px_rgba(17,24,39,0.05)]">
              <div className="mb-[11px] flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-[0.04em] text-[#8E8E93]">오늘의 숙제</span>
                <span className="rounded-full bg-[#2563EB]/[0.09] px-2 py-[3px] text-[10.5px] font-bold text-[#2563EB]">링크 1개</span>
              </div>
              {PEEK.map((item, index) => (
                <div
                  key={item.name}
                  className={`flex items-center gap-2.5 py-[9px] ${index === 0 ? "" : "border-t border-[#111827]/[0.09]"}`}
                >
                  <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-[7px] bg-[#F5F5F7] text-[11px] font-bold text-[#6E6E73]">
                    {index + 1}
                  </span>
                  <b className="text-[13.5px] font-bold tracking-[-0.03em]">{item.name}</b>
                  <span className="ml-auto text-[12px] font-medium text-[#8E8E93]">{item.dose}</span>
                </div>
              ))}
              <div className="mt-2.5 flex items-center gap-1.5 border-t border-[#111827]/[0.09] pt-[11px] text-[11.5px] font-semibold text-[#6E6E73]">
                <span aria-hidden className="h-[5px] w-[5px] rounded-full bg-[#22C55E]" />
                설치 없이 10초, 링크로 열립니다
              </div>
            </div>
          </div>
        </section>

        {/* 2. 다크 스포트라이트 */}
        <Spotlight />

        {/* 3. 인터랙티브 폰 목업 */}
        <PhoneShowcase />

        {/* 4. 벤토 그리드 */}
        <section className="bg-[#F5F5F7] px-[22px] py-[84px] sm:px-7 lg:py-[120px]">
          <div className="mx-auto max-w-[1040px]">
            <div className="max-w-[24em]">
              <p className={KICKER}>Four pieces</p>
              <h2 className="mt-4 text-[clamp(27px,7vw,44px)] font-extrabold leading-[1.2] tracking-[-0.05em] break-keep">
                원장님의 하루에
                <br />
                맞춘 네 가지.
              </h2>
              <p className="mt-3 text-[14.5px] font-medium leading-[1.6] break-keep text-[#6E6E73]">
                기능을 늘리는 대신, 수업과 수업 사이에 필요한 것만 남겼습니다.
              </p>
            </div>

            <div className="mt-[34px] grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-3.5 lg:grid-cols-6 lg:gap-4">
              <Reveal className="sm:col-span-2 lg:col-span-4">
                <article className={BENTO_CARD}>
                  <p className={BENTO_NUMBER}>01</p>
                  <h3 className={BENTO_TITLE}>카카오톡 링크 1개로 전달</h3>
                  <p className={BENTO_BODY}>회원은 앱도, 아이디도 필요 없습니다. 보던 카톡방에 링크만 붙여넣으면 끝.</p>
                  <div className="mt-1.5">
                    <div className="flex items-start gap-2 rounded-[14px] bg-[#F2F2F5] p-[11px]">
                      <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-[#FFE812] text-[8px] font-extrabold text-[#3B1E1E]">
                        원
                      </span>
                      <div className="min-w-0 flex-1 rounded-[12px_12px_12px_4px] bg-white p-[9px] shadow-[0_1px_2px_rgba(17,24,39,0.06)]">
                        <p className="mb-1.5 text-[11px] font-semibold tracking-[-0.03em] text-[#111827]">보인 님, 오늘 숙제예요 💪</p>
                        <div className="flex min-w-0 items-center gap-[7px] rounded-[9px] border border-[#111827]/[0.09] bg-white px-2 py-[7px]">
                          <ChekiMark size={30} />
                          <div className="min-w-0">
                            <b className="block text-[10px] font-bold tracking-[-0.03em]">오늘의 숙제 · 3개</b>
                            <small className="block truncate text-[8.5px] font-semibold text-[#8E8E93]">instructor-sync.app/h/…</small>
                          </div>
                          <svg className="ml-auto shrink-0 text-[#8E8E93]" width="9" height="9" viewBox="0 0 9 9" fill="none" aria-hidden>
                            <path d="M2.5 1.5 6 4.5 2.5 7.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              </Reveal>

              <Reveal className="lg:col-span-2" delay={60}>
                <article className={BENTO_CARD}>
                  <p className={BENTO_NUMBER}>02</p>
                  <h3 className={BENTO_TITLE}>‘완료’와 ‘못 함’의 동등한 기록</h3>
                  <p className={BENTO_BODY}>못 한 날도 남깁니다. 다음 수업에서 물어볼 것이 생기니까요.</p>
                  <div className="mt-auto pt-1.5">
                    <div className="flex gap-2">
                      <div className="flex-1 rounded-[13px] border border-[#2563EB]/[0.2] bg-[#2563EB]/[0.06] px-2.5 py-[11px] text-center text-[#2563EB]">
                        <b className="block text-base font-extrabold tabular-nums tracking-[-0.05em]">3</b>
                        <small className="mt-0.5 block text-[9.5px] font-semibold">완료</small>
                      </div>
                      <div className="flex-1 rounded-[13px] border border-[#111827]/[0.09] bg-[#F5F5F7] px-2.5 py-[11px] text-center text-[#6E6E73]">
                        <b className="block text-base font-extrabold tabular-nums tracking-[-0.05em]">1</b>
                        <small className="mt-0.5 block text-[9.5px] font-semibold">못 함</small>
                      </div>
                    </div>
                    <p className="mt-3 text-[12px] font-medium leading-[1.55] break-keep text-[#6E6E73]">
                      못 한 1회는 다음 수업의 첫 질문이 됩니다 — “힙 브리지, 어디가 불편했어요?”
                    </p>
                  </div>
                </article>
              </Reveal>

              <Reveal className="lg:col-span-2" delay={120}>
                <article className={BENTO_CARD}>
                  <p className={BENTO_NUMBER}>03</p>
                  <h3 className={BENTO_TITLE}>다음 수업 오프닝 멘트 자동 완성</h3>
                  <p className={BENTO_BODY}>기록을 읽고 첫 문장을 준비해 둡니다.</p>
                  <div className="mt-auto pt-1.5">
                    <div className="rounded-[13px] bg-[#0F1523] px-[13px] py-[13px] text-[#E7ECF6]">
                      <small className="mb-[7px] block font-mono text-[8.5px] font-bold tracking-[0.12em] text-[#E7ECF6]/40">
                        OPENING
                      </small>
                      <p className="text-[12px] font-semibold leading-[1.55] tracking-[-0.03em]">
                        “지난주에 무릎이 불편했다고 했죠. 오늘은 깊이만 줄여볼게요.”
                        <span aria-hidden className="landing-caret" />
                      </p>
                    </div>
                  </div>
                </article>
              </Reveal>

              <Reveal className="sm:col-span-2 lg:col-span-4" delay={180}>
                <article className={`${BENTO_CARD} lg:grid lg:grid-cols-[minmax(0,1fr)_220px] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-8`}>
                  <p className={`${BENTO_NUMBER} lg:col-start-1 lg:row-start-1`}>04</p>
                  <h3 className={`${BENTO_TITLE} lg:col-start-1 lg:row-start-2`}>잔여 4회, 재등록 상담 타이밍</h3>
                  <p className={`${BENTO_BODY} lg:col-start-1 lg:row-start-3`}>회원권이 끝나기 전에, 남은 기록으로 대화를 시작합니다.</p>
                  <div className="mt-1.5 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:mt-0 lg:self-center">
                    <div className="flex flex-wrap items-center gap-3.5">
                      <div className="relative h-16 w-16 shrink-0">
                        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden>
                          <circle cx="32" cy="32" r="25" fill="none" stroke="#EDEDF0" strokeWidth="6" />
                          <circle
                            className="landing-ring-dash"
                            cx="32"
                            cy="32"
                            r="25"
                            fill="none"
                            stroke="#2563EB"
                            strokeWidth="6"
                            strokeLinecap="round"
                            transform="rotate(-90 32 32)"
                          />
                        </svg>
                        <b className="absolute inset-0 grid place-items-center text-[19px] font-extrabold tracking-[-0.05em]">4</b>
                      </div>
                      <div>
                        <small className="mb-[3px] block text-[10px] font-bold tracking-[0.02em] text-[#8E8E93]">남은 회차</small>
                        <b className="block text-[12.5px] font-bold tracking-[-0.03em]">10회 중 6회 진행</b>
                      </div>
                      <div aria-hidden className="hidden items-center gap-[5px] lg:flex">
                        {Array.from({ length: 10 }).map((_, index) => (
                          <i
                            key={index}
                            className={`block h-[9px] w-[9px] rounded-full ${index < 6 ? "bg-[#2563EB]" : "bg-[#E9E9EE]"}`}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                </article>
              </Reveal>
            </div>
          </div>
        </section>

        {/* 5. 마무리 + 푸터 */}
        <section className="bg-white px-[22px] pb-[calc(40px+env(safe-area-inset-bottom))] pt-[92px] text-center sm:px-7 lg:pb-[calc(52px+env(safe-area-inset-bottom))] lg:pt-[132px]">
          <div className="mx-auto max-w-[1040px]">
            <p className={KICKER}>운동숙제</p>
            <h2 className="mx-auto mt-4 text-[clamp(31px,8.4vw,56px)] font-extrabold leading-[1.14] tracking-[-0.052em] break-keep">
              오늘 수업부터
              <br />
              바꿔보세요.
            </h2>
            <p className="mx-auto mt-4 max-w-[19em] text-[15.5px] font-medium leading-[1.62] tracking-[-0.02em] break-keep text-[#6E6E73]">
              회원은 링크 하나로, 원장님은 기록 하나로.
            </p>
            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center sm:gap-3.5">
              <Link href="/login" className={CTA_PRIMARY}>
                2분 만에 시작하기
              </Link>
              <Link
                href="/demo"
                className="inline-flex h-[46px] items-center justify-center rounded-full border border-[#111827]/[0.16] px-[22px] text-[14px] font-semibold text-[#6E6E73] transition hover:border-[#111827]/30 hover:text-[#111827]"
              >
                로그인 없이 체험하기
              </Link>
            </div>

            <footer className="mt-16 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#111827]/[0.09] pt-[22px] text-left text-[11px] font-semibold tracking-[-0.01em] text-[#8E8E93]">
              <span className="flex items-center gap-[7px]">
                <ChekiMark size={22} />
                <span className="font-extrabold tracking-[-0.04em] text-[#6E6E73]">운동숙제</span>
              </span>
              <span className="flex items-center gap-4">
                <Link href="/pricing" className="inline-flex min-h-11 items-center">요금</Link>
                <Link href="/terms" className="inline-flex min-h-11 items-center">이용약관</Link>
                <Link href="/privacy" className="inline-flex min-h-11 items-center">개인정보 처리방침</Link>
              </span>
            </footer>
          </div>
        </section>
      </main>
    </div>
  );
}
