import { expect, test } from "@playwright/test";
import { firstListingPath } from "./helpers";

// Runs at 360px (Galaxy S8 project). The sticky bar's price used to be cut
// off ("€2800 +P…") at this width.
test("listing action bar shows the full price", async ({ page }) => {
  const path = await firstListingPath(page);
  await page.goto(path);
  const bar = page.locator("div.fixed.bottom-0");
  await expect(bar).toBeVisible();
  const price = bar.locator(".truncate").last();
  const truncated = await price.evaluate((el) => el.scrollWidth > el.clientWidth);
  expect(truncated).toBe(false);
  await expect(bar.getByRole("button", { name: /Rādīt/ })).toBeVisible();
});

test("map sheet expands when the heading is tapped", async ({ page }) => {
  await page.goto("/lv/map?mode=sell");
  const h1 = page.locator("h1");
  await expect(h1).toBeVisible();
  const before = (await h1.boundingBox())!.y;
  await h1.click();
  await expect.poll(async () => (await h1.boundingBox())!.y).toBeLessThan(before - 50);
});
