import { expect, test } from "@playwright/test";

test("homepage renders with one h1 and the main nav", async ({ page }) => {
  const res = await page.goto("/lv");
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveCount(1);
  const nav = page.locator("header nav");
  await expect(nav.getByRole("link", { name: "Karte" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Visi sludinājumi" })).toBeVisible();
});

test("unknown page returns 404", async ({ request }) => {
  const res = await request.get("/lv/this-page-does-not-exist");
  expect(res.status()).toBe(404);
});

test("sitemap lists the catalog page", async ({ request }) => {
  const res = await request.get("/sitemap.xml");
  expect(res.status()).toBe(200);
  expect(await res.text()).toContain("/lv/sludinajumi");
});

test("robots.txt is served", async ({ request }) => {
  const res = await request.get("/robots.txt");
  expect(res.status()).toBe(200);
});
