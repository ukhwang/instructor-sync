/** 연필 버디 (Figma 'Mascot / PencilBuddy' 에서 그대로 내보낸 SVG) */
export function PencilBuddy({ size = 56, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="연필 버디"
    >
      <path d="M36.75 3.5H19.25C17.317 3.5 15.75 5.067 15.75 7V7.875C15.75 9.808 17.317 11.375 19.25 11.375H36.75C38.683 11.375 40.25 9.808 40.25 7.875V7C40.25 5.067 38.683 3.5 36.75 3.5Z" fill="#111111" strokeWidth="1.6" stroke="#111111" />
      <path d="M40.25 11.375H15.75V15.75H40.25V11.375Z" fill="#E8EAED" strokeWidth="1.6" stroke="#111111" />
      <path d="M40.25 15.75H15.75V41.125H40.25V15.75Z" fill="white" strokeWidth="1.6" stroke="#111111" />
      <path d="M15.75 41.125H40.25L28 53.8125L15.75 41.125Z" fill="#F3E7D3" strokeWidth="1.6" strokeLinejoin="round" stroke="#111111" />
      <path d="M25.025 50.75H30.975L28 53.8125L25.025 50.75Z" fill="#111111" />
      <path d="M21.4375 22.925L25.8125 23.975" strokeWidth="1.6" strokeLinecap="round" stroke="#111111" />
      <path d="M30.1875 23.275L34.5625 21.35" strokeWidth="1.6" strokeLinecap="round" stroke="#111111" />
      <path d="M24.0625 28.7C24.9323 28.7 25.6375 27.9948 25.6375 27.125C25.6375 26.2551 24.9323 25.55 24.0625 25.55C23.1926 25.55 22.4875 26.2551 22.4875 27.125C22.4875 27.9948 23.1926 28.7 24.0625 28.7Z" fill="#111111" />
      <path d="M32.375 28.7C33.2448 28.7 33.95 27.9948 33.95 27.125C33.95 26.2551 33.2448 25.55 32.375 25.55C31.5051 25.55 30.8 26.2551 30.8 27.125C30.8 27.9948 31.5051 28.7 32.375 28.7Z" fill="#111111" />
      <path d="M25.8125 33.425C27.2125 33.95 28.7875 33.95 30.1875 32.9" strokeWidth="1.6" strokeLinecap="round" stroke="#111111" />
      <path d="M15.75 29.75L10.5 33.25" strokeWidth="1.6" strokeLinecap="round" stroke="#111111" />
      <path d="M40.25 27.5625L45.0625 31.0625L40.25 34.5625" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" stroke="#111111" />
    </svg>
  );
}

/** 버디 + 말풍선 (Figma 'MascotGuide') */
export function BuddySays({ children, label = "연필 버디" }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="flex items-start gap-3">
      <PencilBuddy size={52} className="shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="mb-1 text-xs font-semibold text-[#4B5563]">{label}</p>
        <div className="rounded-[18px] rounded-tl-md bg-[#F5F6F8] px-4 py-3 text-[16px] leading-relaxed text-[#111111]">
          {children}
        </div>
      </div>
    </div>
  );
}

/** 첫 진입 단계 표시 (Figma '● ━ ● ● ●  1/5') */
export function StepDots({ step, total }: { step: number; total: number }) {
  return (
    <div className="flex items-center justify-between" aria-label={`${total}단계 중 ${step}단계`}>
      <div className="flex items-center gap-1.5" aria-hidden>
        {Array.from({ length: total }, (_, index) => (
          <span
            key={index}
            className={
              index + 1 === step
                ? "h-1.5 w-6 rounded-full bg-[#111111]"
                : index + 1 < step
                  ? "size-1.5 rounded-full bg-[#111111]"
                  : "size-1.5 rounded-full bg-[#C9CDD2]"
            }
          />
        ))}
      </div>
      <span className="text-sm font-semibold tabular-nums text-[#4B5563]">
        {step} / {total}
      </span>
    </div>
  );
}
