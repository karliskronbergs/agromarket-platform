import type { Page } from "@playwright/test";

// Listings expire and profiles come and go, so tests find a live one via
// the catalog page instead of hard-coding ids.
export async function firstListingPath(page: Page): Promise<string> {
  await page.goto("/lv/sludinajumi?mode=sell");
  const href = await page.locator('main a[href*="/listings/"]').first().getAttribute("href");
  if (!href) throw new Error("No active sell listings on the catalog page to test against");
  return href;
}

export async function firstProfilePath(page: Page): Promise<string> {
  await page.goto("/lv/sludinajumi?mode=profiles");
  const href = await page.locator('main a[href*="/profiles/"]').first().getAttribute("href");
  if (!href) throw new Error("No active profiles on the catalog page to test against");
  return href;
}

// "+371 28•• ••••" -- country code, two digits, the rest masked.
export const MASKED_PHONE = /\+\d{3} \d{2}[\d ]*•/;
