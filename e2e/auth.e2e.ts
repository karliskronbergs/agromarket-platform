import { expect, test } from "@playwright/test";
import { firstListingPath } from "./helpers";

test("login page shows the sign-in form", async ({ page }) => {
  await page.goto("/lv/auth/login");
  await expect(page.locator('input[type="email"]')).toBeVisible();
  await expect(page.locator('input[type="password"]')).toBeVisible();
});

// Regression: this navigation crashed the page (turnstile.reset() with
// nothing rendered), and the widget never rendered on client-navigated
// pages. Needs NEXT_PUBLIC_TURNSTILE_SITE_KEY at build time -- CI uses
// Cloudflare's always-pass test key.
test("login -> forgot password by link keeps the captcha widget working", async ({ page }) => {
  test.skip(!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !!process.env.CI, "no Turnstile site key in this build");
  await page.goto("/lv/auth/login");
  await page.locator('a[href*="forgot-password"]').first().click();
  await expect(page).toHaveURL(/forgot-password/);
  await expect(page.getByText("Kaut kas nogāja greizi")).toHaveCount(0);
  // The widget's own iframe sits in a closed shadow root; the hidden token
  // input it adds to the form is what the server actually needs.
  await expect(page.locator('form input[name="cf-turnstile-response"]')).toBeAttached({ timeout: 15_000 });
});

test("dashboard redirects logged-out visitors to login", async ({ request }) => {
  const res = await request.get("/lv/dashboard", { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()["location"]).toContain("/lv/auth/login");
});

// Was a ~1.5s client-side fallback redirect when the check lived in
// page.tsx -- must be a real 307 straight to login with a way back.
test("report page redirects logged-out visitors to login with next=", async ({ page, request }) => {
  const listingPath = await firstListingPath(page);
  const listingId = listingPath.split("/").pop();
  const res = await request.get(`/lv/report/listing/${listingId}`, { maxRedirects: 0 });
  expect(res.status()).toBe(307);
  expect(res.headers()["location"]).toBe(
    `/lv/auth/login?next=${encodeURIComponent(`/lv/report/listing/${listingId}`)}`,
  );
});
