import { expect, test } from "@playwright/test";

test("catalog: mode toggle switches to businesses", async ({ page }) => {
  await page.goto("/lv/sludinajumi");
  await expect(page.locator("h1")).toHaveCount(1);
  await page.getByRole("link", { name: "Uzņēmumi" }).first().click();
  await expect(page).toHaveURL(/mode=profiles/, { timeout: 15_000 });
  await expect(page.locator('main a[href*="/profiles/"]').first()).toBeVisible();
});

test("catalog: category chip opens the subcategory dropdown", async ({ page }) => {
  await page.goto("/lv/sludinajumi");
  await page.locator('[data-chip]:has-text("Lopkopība")').click();
  await expect(page.getByText("Visas apakškategorijas")).toBeVisible();
});

test("map: renders the map and at least one pin", async ({ page }) => {
  await page.goto("/lv/map?mode=sell");
  await expect(page.locator("h1")).toHaveCount(1);
  await expect(page.locator(".leaflet-container")).toBeVisible();
  // Pins (and clusters) are Leaflet divIcon markers.
  await expect(page.locator(".leaflet-marker-icon").first()).toBeAttached({ timeout: 15_000 });
});
