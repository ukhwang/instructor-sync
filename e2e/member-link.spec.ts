import { randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { e2eEnv } from "./support/env";
import { createMember, rpc, select, signUpTrainer } from "./support/supabase";

interface Created {
  success: boolean;
  id: string;
}

test("회원 링크: 번호 확인 → 동의 → 숙제, 토큰만으로는 API 조회 불가", async ({ page }, testInfo) => {
  const trainer = await signUpTrainer(`link-${testInfo.project.name}`);
  const member = await createMember(trainer, "김링크");
  const token = randomBytes(12).toString("hex");
  const created = await rpc<Created>(trainer, "create_homework_v2", {
    p_request_id: randomUUID(),
    p_member_id: member.id,
    p_why: "허리를 받쳐 주는 근육을 깨우는 운동이에요.",
    p_token: token,
    p_token_expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString(),
    p_items: [
      { order_index: 1, name: "스쿼트", cue: "발뒤꿈치로 바닥을 눌러요", target_sets: 1, target_reps: "10회", effort_kind: "reps", reps: 10, rest_seconds: 10, requirement: "required" },
    ],
    p_assignment_purpose: null,
    p_burden_budget_seconds: null,
    p_source_homework_id: null,
  });
  expect(created.success).toBe(true);

  await test.step("토큰만 아는 사람은 API 로 볼 수 없다", async () => {
    const { supabaseUrl, anonKey } = e2eEnv();
    for (const fn of ["open_homework", "open_homework_loop"]) {
      const response = await fetch(`${supabaseUrl}/rest/v1/rpc/${fn}`, {
        method: "POST",
        headers: { apikey: anonKey, "Content-Type": "application/json" },
        body: JSON.stringify({ p_token: token }),
      });
      expect([401, 403, 404], fn).toContain(response.status);
    }
  });

  await page.goto(`/h/${token}`);
  await expect(page.getByRole("heading", { name: "휴대폰 번호 뒷자리 4자리" })).toBeVisible();
  await expect(page.locator("body")).not.toContainText("스쿼트");
  for (const digit of member.phone.slice(-4)) await page.getByRole("button", { name: digit, exact: true }).click();

  await expect(page.getByRole("heading", { name: /시작 전에 확인해주세요/ })).toBeVisible();
  const start = page.getByRole("button", { name: "동의하고 시작하기" });
  await expect(start).toBeDisabled();
  await page.getByRole("checkbox", { name: /개인정보 동의/ }).check();
  await expect(start).toBeDisabled();
  await page.getByRole("checkbox", { name: /건강정보 동의/ }).check();
  await testInfo.attach("consent", { body: await page.screenshot(), contentType: "image/png" });
  await page.screenshot({ path: `test-results/consent-${testInfo.project.name}.png` });
  await start.click();

  await expect(page.getByText(/반가워요/)).toBeVisible();
  expect(await select<unknown[]>(trainer, `member_consents?select=id&member_id=eq.${member.id}`)).toHaveLength(1);
  await page.reload();
  await expect(page.getByText(/반가워요/)).toBeVisible();
  await page.getByRole("button", { name: "다음" }).click();
  await page.getByRole("button", { name: "눌러서 들어보기" }).click();
  await page.getByRole("button", { name: "들려요", exact: true }).click();
  await expect(page.getByRole("heading", { name: "오늘 운동", exact: true })).toBeVisible();
  await page.screenshot({ path: `test-results/today-${testInfo.project.name}.png` });

  await page.getByRole("button", { name: "소리 없이 직접 넘길게요" }).click();
  await expect(page.getByRole("heading", { name: "스쿼트" })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: `test-results/workout-${testInfo.project.name}.png` });
  await page.getByRole("button", { name: "1세트 완료! 마무리" }).click();
  await page.getByRole("radio", { name: /아픔/ }).click();
  await page.getByRole("button", { name: "허리", exact: true }).click();
  await page.getByRole("button", { name: "7점", exact: true }).click();
  await expect(page.getByText(/의료기관 진료를 권고/)).toBeVisible();
  await page.getByRole("button", { name: "선생님께 보내기" }).click();
  await expect
    .poll(async () => (await select<unknown[]>(trainer, `homework_submissions?select=id&homework_id=eq.${created.id}`)).length)
    .toBe(1);
});

test("가입은 약관 동의가 필요하고, 약관은 운영자 정보가 없으면 초안으로 표시된다", async ({ page }, testInfo) => {
  const email = `ui-${testInfo.project.name}-${Date.now()}@e2e.local`;
  await page.goto("/login");
  await page.getByRole("button", { name: /회원가입/ }).click();
  await page.getByPlaceholder("trainer@gym.com").fill(email);
  await page.getByPlaceholder("••••••••").fill(`E2e-${randomUUID()}`);
  await page.getByRole("button", { name: "강사 계정 생성하기" }).click();
  await expect(page.getByText("이용약관과 개인정보 처리방침에 동의해주세요.")).toBeVisible();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "강사 계정 생성하기" }).click();
  await expect(page.getByText(/회원가입이 완료/)).toBeVisible();

  await page.context().clearCookies();
  await page.goto("/reset-password");
  await expect(page.getByRole("heading", { name: "링크가 끝났거나 이미 썼어요" })).toBeVisible();
  for (const path of ["/terms", "/privacy"]) {
    await page.goto(path);
    await expect(page.getByRole("status")).toContainText("공개 전 초안");
  }
});
