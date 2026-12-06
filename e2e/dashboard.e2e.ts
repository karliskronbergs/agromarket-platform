import { expect, test } from "@playwright/test";
import { adminSessionCookies } from "./session";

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

// With the admin key the session is created directly (works with Supabase
// captcha protection on); without it, falls back to the real login form
// (only works while captcha protection is off).
const useAdminSession = !!process.env.SUPABASE_SERVICE_ROLE_KEY;

test("logged-in user can open every dashboard page", async ({ page, baseURL }) => {
  test.skip(!email || (!useAdminSession && !password), "E2E test account secrets not set");

  const clientErrors: string[] = [];
  page.on("pageerror", (err) => clientErrors.push(`${page.url()}: ${err.message}`));

  await test.step(useAdminSession ? "log in via admin session" : "log in through the login form", async () => {
    if (useAdminSession) {
      await page.context().addCookies(await adminSessionCookies(email!, baseURL!));
      await page.goto("/lv/dashboard");
    } else {
      await page.goto("/lv/auth/login");
      await page.locator('input[name="email"]').fill(email!);
      await page.locator("#password").fill(password!);
      await page.locator('button[type="submit"]').click();
    }
    await expect(page).toHaveURL(/\/lv\/dashboard/, { timeout: 15_000 });
  });

  for (const path of DASHBOARD_PAGES) {
    await test.step(path, async () => {
      const res = await page.goto(path);
      expect(res?.status(), `${path} status`).toBeLessThan(400);
      expect(page.url(), `${path} bounced to login`).not.toContain("/auth/login");
      // The dashboard frame's sign-out button: proves the logged-in shell
      // rendered (not every page has an h1 -- the no-profile overview is
      // just a "create your profile" card).
      await expect(page.locator("aside").getByRole("button", { name: "Iziet" })).toBeVisible();
      await expect(page.getByText("Kaut kas nogāja greizi")).toHaveCount(0);
    });
  }

  expect(clientErrors).toEqual([]);
});
