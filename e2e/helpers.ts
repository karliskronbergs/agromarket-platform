import type { Page } from "@playwright/test";

// Listings expire and profiles come and go, so tests find a live one via
// the catalog page instead of hard-coding ids.
// The catalog groups a seller's 3+ listings on a shelf into one card that
// links to their profile (catalog-units.ts), so it can hold no direct listing
// link at all -- then follow the first group card, as a visitor would.
export async function firstListingPath(page: Page): Promise<string> {
  await page.goto("/lv/sludinajumi?mode=sell");
  const listing = page.locator('main a[href*="/listings/"]');
  const group = page.locator('main a[href*="plaukts="]');
  await listing.or(group).first().waitFor({ state: "attached" });
  let href: string | null;
  if ((await listing.count()) > 0) {
    href = await listing.first().getAttribute("href");
  } else {
    // The profile page has no <main>; its listing cards are the only
    // /listings/ links (some hidden: desktop shows a shelf's first row).
    await page.goto((await group.first().getAttribute("href"))!);
    const onProfile = page.locator('a[href*="/listings/"]').first();
    await onProfile.waitFor({ state: "attached" });
    href = await onProfile.getAttribute("href");
  }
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
