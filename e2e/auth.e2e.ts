import { expect, test } from "@playwright/test";
import { firstListingPath } from "./helpers";

test("login page shows the sign-in form", async ({ page }) => {
  await page.goto("/lv/auth/login");
  await expect(page.locator('input[type="email"]')).toBeVisible();
  await expect(page.locator('input[type="password"]')).toBeVisible();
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
