import { expect, test } from "@playwright/test";
import { MASKED_PHONE, firstListingPath, firstProfilePath } from "./helpers";

// Never clicks the reveal button: that writes to contact_reveals in the
// production database and counts against the per-IP rate limit.

test("listing page: title, structured data, masked contact", async ({ page, request }) => {
  const path = await firstListingPath(page);
  const res = await page.goto(path);
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveCount(1);

  const jsonLd = await page.locator('script[type="application/ld+json"]').allTextContents();
  const types = jsonLd.map((s) => (JSON.parse(s) as { "@type": string })["@type"]);
  expect(types).toContain("Product");

  const contactButton = page.locator("#contact button").last();
  await expect(contactButton).toBeVisible();
  const label = (await contactButton.innerText()).trim();
  expect(MASKED_PHONE.test(label) || label.includes("Rādīt")).toBe(true);

  // Contact details must not exist anywhere in the page until clicked.
  const html = await (await request.get(path)).text();
  expect(html).not.toContain("tel:");
  expect(html).not.toContain("mailto:");
});

test("profile page: title, contacts card, no contact details in source", async ({ page, request }) => {
  const path = await firstProfilePath(page);
  const res = await page.goto(path);
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveCount(1);
  // getByRole skips hidden elements -- the inactive "Par saimniecību" panel
  // also contains a (mobile) contacts card, rendered but hidden.
  await expect(page.getByRole("heading", { level: 2, name: "Kontakti", exact: true })).toBeVisible();

  const html = await (await request.get(path)).text();
  expect(html).not.toContain("tel:");
  expect(html).not.toContain("mailto:");
});
