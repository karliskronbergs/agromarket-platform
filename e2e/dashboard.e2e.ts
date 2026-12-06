import { expect, test } from "@playwright/test";

// Logs in with a dedicated test account and opens every dashboard page.
// Read-only like the rest of the suite: no form is ever submitted (a
// saved profile would show up publicly on the map and catalog, so the
// test account should never have one).
const email = process.env.E2E_USER_EMAIL;
const password = process.env.E2E_USER_PASSWORD;

const DASHBOARD_PAGES = [
  "/lv/dashboard",
  "/lv/dashboard/profile",
  "/lv/dashboard/listings",
  "/lv/dashboard/listings/new",
  "/lv/dashboard/messages",
  "/lv/dashboard/account",
];

test("logged-in user can open every dashboard page", async ({ page }) => {
  test.skip(!email || !password, "E2E_USER_EMAIL / E2E_USER_PASSWORD not set");

  const clientErrors: string[] = [];
  page.on("pageerror", (err) => clientErrors.push(`${page.url()}: ${err.message}`));

  await test.step("log in through the login form", async () => {
    await page.goto("/lv/auth/login");
    await page.locator('input[name="email"]').fill(email!);
    await page.locator("#password").fill(password!);
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(/\/lv\/dashboard/, { timeout: 15_000 });
  });

  for (const path of DASHBOARD_PAGES) {
    await test.step(path, async () => {
      const res = await page.goto(path);
      expect(res?.status(), `${path} status`).toBeLessThan(400);
      expect(page.url(), `${path} bounced to login`).not.toContain("/auth/login");
      await expect(page.locator("h1").first()).toBeVisible();
      await expect(page.getByText("Kaut kas nogāja greizi")).toHaveCount(0);
    });
  }

  expect(clientErrors).toEqual([]);
});
