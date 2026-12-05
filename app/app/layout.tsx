import { TrainerMobileHeader, TrainerSidebar, TrainerTabBar } from "@/components/TrainerNav";
import { MotionPageTransition } from "@/components/motion/MotionPageTransition";
import { getCurrentTrainerProfile } from "@/lib/db-server";

export const dynamic = "force-dynamic";

export default async function TrainerAppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // 사이드바 하단 이름 표시용 읽기. 실패해도 null 을 돌려주는 기존 함수라 화면을 막지 않는다.
  const profile = await getCurrentTrainerProfile();
  const trainerName = profile?.name?.trim() || "원장님";

  return (
    <div className="flex min-h-screen bg-white text-ink">
      <TrainerSidebar trainerName={trainerName.replace(/\s*원장님$/, "")} studioLabel={profile?.email ?? null} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TrainerMobileHeader />
        <main className="mx-auto w-full max-w-[1180px] flex-1 px-5 pb-32 pt-6 lg:px-10 lg:pb-16 lg:pt-8">
          <MotionPageTransition>{children}</MotionPageTransition>
        </main>
      </div>
      <TrainerTabBar />
    </div>
  );
}
