import Link from "next/link";
import { COPY } from "@/lib/copy";

const PILLARS = [
  {
    label: "01",
    title: "카카오톡 링크 1개로 전달",
    body: "회원은 앱 설치도, 회원가입도 필요 없습니다. 카톡에 복사해 붙여넣는 URL 하나로 10초 만에 오늘 할 동작을 확인합니다.",
  },
  {
    label: "02",
    title: "‘완료’와 ‘못 함’의 동일한 위계",
    body: "못 했다고 의지를 탓하지 않습니다. 완료/못함 모두 1-Tap으로 동등하게 기록되고, 남겨진 통증과 피드백은 다음 수업의 첫 대화 주제가 됩니다.",
  },
  {
    label: "03",
    title: "다음 수업 오프닝 멘트 자동 완성",
    body: "“지난주 숙제는 어떠셨는지, 남겨주신 느낌부터 확인하고 오늘 수업을 시작할게요.” 회원 기록을 바탕으로 강사가 수업 시작 전에 읽을 문장을 준비합니다.",
  },
  {
    label: "04",
    title: "잔여 4회: 재등록 상담 준비",
    body: "만료가 임박하면 회원 기록을 바탕으로 상담 문장을 준비합니다. 회원의 현재 상태를 확인하고 다음 수업 방향을 함께 상의할 수 있습니다.",
  },
] as const;

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col justify-between bg-white text-ink">
      <header className="border-b border-line">
        <div className="brutalist-container flex min-h-16 items-center justify-between">
          <span className="text-xl font-bold tracking-tight">{COPY.BRAND_NAME}</span>
          <Link href="/login" className="ds-btn-text text-sm">
            강사 로그인
          </Link>
        </div>
      </header>

      <main className="brutalist-container flex-1 py-16 md:py-24">
        <div className="max-w-3xl">
          <p className="ds-badge mb-6">B2B 피트니스 SaaS — 수업↔수업 연결 장치</p>

          <h1 className="mb-6 text-[34px] font-bold leading-[1.25] tracking-tight sm:text-5xl md:text-[56px]">
            피트니스 CRM이 아닙니다.
            <br />
            회원 기록을 다음 수업으로 잇는
            <br />
            운동숙제 루프입니다.
          </h1>

          <p className="mb-10 max-w-2xl text-lg leading-relaxed text-ink-secondary md:text-xl">
            수업과 수업 사이에 회원이 숙제를 확인하고, 해본 뒤 느낀 점을 남기게 해
            강사가 다음 수업을 준비할 수 있게 합니다.
          </p>

          <div className="flex flex-wrap gap-3">
            <Link href="/login" className="ds-btn-primary min-h-14 px-6 text-base">
              강사 시작하기 (2분 완성)
            </Link>
            <Link href="/demo" className="ds-btn-secondary min-h-14 px-6 text-base">
              로그인 없이 체험하기
            </Link>
          </div>
        </div>

        <div className="mt-20 grid grid-cols-1 gap-x-10 gap-y-10 md:grid-cols-2">
          {PILLARS.map((pillar) => (
            <section key={pillar.label} className="border-t border-line pt-6">
              <p className="text-sm font-bold tabular-nums text-ink-tertiary">{pillar.label}</p>
              <h3 className="mt-2 text-xl font-bold tracking-tight">{pillar.title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-secondary">{pillar.body}</p>
            </section>
          ))}
        </div>
      </main>

      <footer className="border-t border-line py-6">
        <div className="brutalist-container flex flex-wrap items-center justify-between gap-4 text-xs text-ink-tertiary">
          <div>
            <strong className="text-ink">운동숙제</strong> — 수업과 수업 사이, 회원의 몸을 이어주는 기록
          </div>
          <Link href="/login" className="hover:text-ink">
            이미 계정이 있으면 로그인
          </Link>
        </div>
      </footer>
    </div>
  );
}
