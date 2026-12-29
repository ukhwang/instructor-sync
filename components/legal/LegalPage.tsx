import Link from "next/link";
import { isOperatorReady, LEGAL_VERSION, OPERATOR } from "@/lib/legal";

export interface LegalSection {
  title: string;
  body: string[];
}

export function LegalPage({ title, sections }: { title: string; sections: LegalSection[] }) {
  const rows = [
    ["운영자", OPERATOR.name],
    ["대표", OPERATOR.owner],
    ["문의", OPERATOR.email],
    ["주소", OPERATOR.address],
    ["사업자등록번호", OPERATOR.businessNumber],
    ["통신판매업 신고번호", OPERATOR.mailOrderNumber],
  ].filter(([, value]) => value);

  return (
    <main className="mx-auto w-full max-w-[680px] px-5 py-10 text-ink">
      <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-ink-tertiary">
        운동숙제 홈
      </Link>
      <h1 className="mt-4 text-[28px] font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-sm text-ink-tertiary">시행일 {LEGAL_VERSION}</p>
      {!isOperatorReady() && (
        <p role="status" className="mt-5 rounded-2xl bg-subtle p-4 text-[15px] font-semibold">
          공개 전 초안입니다. 운영자 정보와 문구 확인이 끝나면 확정합니다.
        </p>
      )}
      <div className="mt-8 space-y-8">
        {sections.map((section) => (
          <section key={section.title}>
            <h2 className="text-lg font-bold">{section.title}</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] leading-relaxed text-ink-secondary">
              {section.body.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      {rows.length > 0 && (
        <dl className="mt-10 space-y-1 border-t border-line pt-5 text-[13px] text-ink-tertiary">
          {rows.map(([label, value]) => (
            <div key={label} className="flex gap-2">
              <dt className="shrink-0">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </main>
  );
}
