import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { createMember, signUpTrainer, type TrainerSession } from "./support/supabase";

/** 로컬 테스트 DB 전용. 운영자 지정·가격 설정·기간 만료처럼 앱에 입구가 없는 준비 작업만 한다. */
function localSql(sql: string): void {
  execFileSync("psql", ["-h", "127.0.0.1", "-p", process.env.PG_PORT ?? "54322", "-U", "postgres", "-d", "postgres_e2e", "-v", "ON_ERROR_STOP=1", "-q", "-c", sql]);
}

async function login(page: Page, trainer: TrainerSession): Promise<void> {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByPlaceholder("trainer@gym.com").fill(trainer.email);
  await page.getByPlaceholder("••••••••").fill(trainer.password);
  await page.getByRole("button", { name: "대시보드 로그인" }).click();
  await expect(page).toHaveURL(/\/app(\/|$|\?)/);
}

test("체험 → 계좌이체 신청 → 운영자 확인 → 만료되면 등록만 막힘", async ({ page }, testInfo) => {
  const project = testInfo.project.name;
  const trainer = await signUpTrainer(`bill-${project}`);
  const admin = await signUpTrainer(`admin-${project}`);
  await createMember(trainer, "김결제");
  localSql(`UPDATE public.plans SET price_krw = 10000 WHERE id = 'standard'; INSERT INTO public.app_admins(user_id) VALUES ('${admin.userId}')`);

  await login(page, trainer);
  await page.goto("/app/billing");
  await expect(page.getByText("28일 남았어요")).toBeVisible();
  await expect(page.getByText("회원 1/30명")).toBeVisible();
  await expect(page.getByRole("button", { name: /카드/ })).toHaveCount(0); // 카드 키가 없으면 버튼도 없다
  await page.screenshot({ path: `test-results/billing-${project}.png` });
  await page.getByRole("button", { name: "계좌이체로 1개월 신청하기" }).click();
  await expect(page.getByText(/10,000원 계좌이체를 신청했어요/)).toBeVisible();
  const hidden = await page.goto("/app/admin/payments");
  expect(hidden?.status()).toBe(404);

  await login(page, admin);
  await page.goto("/app/admin/payments");
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByRole("listitem").filter({ hasText: trainer.email }).getByRole("button", { name: "입금 확인" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: trainer.email }).getByText(/결제 완료/)).toBeVisible();
  await page.screenshot({ path: `test-results/admin-${project}.png` });

  await login(page, trainer);
  await page.goto("/app/billing");
  await expect(page.getByText(/(5[6-9]|60)일 남았어요/)).toBeVisible();

  localSql(`UPDATE public.subscriptions SET current_period_end = now() - interval '1 minute' WHERE trainer_id = '${trainer.userId}'`);
  await expect(createMember(trainer, "막힘")).rejects.toThrow(/subscription_expired/);
  await page.goto("/app/members");
  await expect(page.getByText(/이용 기간이 끝났어요/)).toBeVisible();
  await expect(page.getByText("김결제").first()).toBeVisible();
  await page.goto("/pricing");
  await expect(page.getByText("월 10,000원")).toBeVisible();
});

test("갱신 결제 주소는 비밀값 없이 열리지 않는다", async ({ request }) => {
  expect((await request.get("/api/billing/renew")).status()).toBe(401);
});
