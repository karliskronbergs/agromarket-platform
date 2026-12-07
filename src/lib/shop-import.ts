// Importing a business's web-shop products as lauks24.lv listings. Reads
// WooCommerce's public Store API (/wp-json/wc/store/v1/products) -- the
// same data the shop's own pages use, no key needed -- and turns each
// product into listing fields. Everything here except fetchWooProducts is
// pure, see shop-import.test.ts.

export type WooProduct = {
  id: number;
  name: string;
  permalink: string;
  sku?: string;
  short_description: string;
  description: string;
  prices: { price: string; currency_code: string; currency_minor_unit: number };
  price_html: string;
  images: { src: string }[];
  categories: { id: number; name: string; slug: string }[];
  is_in_stock: boolean;
  is_purchasable: boolean;
  add_to_cart?: { minimum?: number; multiple_of?: number };
};

export type ImportCandidate = {
  externalId: string;
  title: string;
  description: string;
  price: number | null;
  priceUnit: "kg" | "t" | null;
  plusVat: boolean;
  imageUrl: string | null;
  url: string;
  shopCategory: string;
  inStock: boolean;
};

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#039;": "'",
  "&#8211;": "–",
  "&#8212;": "—",
  "&ndash;": "–",
  "&mdash;": "—",
  "&euro;": "€",
};

// Shop HTML -> plain text that still reads well: paragraphs and <br> become
// line breaks, list items become "• " lines (so a mix's composition stays
// one component per line), everything else is stripped.
export function htmlToText(html: string | null | undefined): string {
  if (!html) return "";
  return html
    .replace(/<\s*br\s*\/?>/gi, "\n")
    .replace(/<\s*li[^>]*>/gi, "\n• ")
    .replace(/<\/\s*(p|div|h[1-6]|ul|ol|tr)\s*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&[a-z#0-9]+;/gi, (e) => ENTITIES[e.toLowerCase()] ?? e)
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    // list items wrapped in their own <p> come out double-spaced
    .replace(/^(• .*)\n\n(?=• )/gm, "$1\n")
    .replace(/^(• .*)\n\n(?=• )/gm, "$1\n")
    .trim();
}

// Short + full description, without repeating the short one when the full
// text already starts with it, plus the shop's minimum order.
export function buildDescription(product: WooProduct, unit: string | null): string {
  const short = htmlToText(product.short_description);
  const full = htmlToText(product.description);
  const parts = [short];
  if (full && !full.startsWith(short)) parts.push(full);
  else if (full) parts[0] = full;

  const min = product.add_to_cart?.minimum ?? 1;
  const step = product.add_to_cart?.multiple_of ?? 1;
  if (min > 1 || step > 1) {
    const u = unit ? ` ${unit}` : "";
    const stepText = step > 1 && step !== min ? `, solis ${step}${u}` : "";
    parts.push(`Min. pasūtījums ${min}${u}${stepText}.`);
  }
  return parts.filter(Boolean).join("\n\n").slice(0, 4000);
}

// "15,90 € / kg bez PVN 19,24 € / kg ar PVN" -> unit kg, price excludes VAT.
export function parsePriceInfo(priceHtml: string): { unit: "kg" | "t" | null; plusVat: boolean } {
  const text = htmlToText(priceHtml).toLowerCase();
  const unit = /\/\s*kg\b/.test(text) ? "kg" : /\/\s*t\b/.test(text) ? "t" : null;
  const plusVat = /bez\s+pvn|excl\.?\s*vat|ex\.?\s*vat/.test(text);
  return { unit, plusVat };
}

export function toCandidate(product: WooProduct): ImportCandidate {
  const { unit, plusVat } = parsePriceInfo(product.price_html);
  const minor = product.prices.currency_minor_unit ?? 2;
  const raw = Number(product.prices.price);
  const price = Number.isFinite(raw) && raw > 0 ? raw / 10 ** minor : null;
  return {
    externalId: String(product.id),
    title: htmlToText(product.name).slice(0, 160),
    description: buildDescription(product, unit),
    price,
    priceUnit: unit,
    plusVat,
    imageUrl: product.images[0]?.src ?? null,
    url: product.permalink,
    shopCategory: product.categories[0]?.name ?? "",
    inStock: product.is_in_stock,
  };
}

// --- Category suggestions ---------------------------------------------------
// Keyword rules on the product name, checked in order (first match wins),
// mapping to our category slugs. Latvian seed names; extend as new shops
// come in. Shop categories that are clearly one of ours (e.g. "Āboliņi")
// are matched the same way, via the category name.
// ("Zālāju maisījumi" itself isn't a leaf any more -- a mix only gets a
// category from its shop category, i.e. its use; otherwise the admin picks.)
const KEYWORD_RULES: [RegExp, string][] = [
  [/esparset/i, "esparsete"],
  [/āboliņ|lucern|vanagnadziņ|ragaini/i, "taurinziezi"],
  [/facēlij/i, "facelija"],
  [/lupīn/i, "lupinas"],
  [/galeg/i, "austrumu-galega"],
  [/amoliņ/i, "amolins"],
  [/ežzied/i, "ezziede"],
  [/daglīt/i, "daglitits"],
  [/airen|auzen|timotiņ|kamolzāl|skaren|lapsast|smilg|lāčauz|stiebrzāl/i, "stiebrzales"],
  [/kviež|kvieš/i, "kviesi"],
  [/mieži|miež/i, "miezi"],
  [/rudz/i, "rudzi"],
  [/tritikāl/i, "tritikale"],
  [/\bauzas\b|\bauzu\b/i, "auzas"],
  [/rapš|rapsi/i, "rapsis"],
  [/ripš|ripsi/i, "ripsis"],
  [/rutk/i, "rutki"],
  [/redīs/i, "citi-krustziezi"],
  [/sinep/i, "sinepes"],
  [/zirņ|pupa|pupi|vīķ|griķ|lēc|soj|\blin[iu]\b|saulespuķ|kaņep/i, "citas-seklas"],
];

// The shop's own category, when it decides the answer on its own.
const SHOP_CATEGORY_RULES: [RegExp, string | "skip"][] = [
  [/apzaļumošan|ceļmal|infrastruktūr/i, "skip"],
  [/zaļmēslojum/i, "zalmeslojumi"],
  [/pļaušan\S* un ganīšan/i, "zalaju-maisijumi-plausanai-un-ganisanai"],
  [/ganīšan/i, "zalaju-maisijumi-ganisanai"],
  [/pļaušan/i, "zalaju-maisijumi-plausanai"],
  [/āboliņ/i, "taurinziezi"],
];

// Our category slug for a product, "skip" for products not to import, or
// null when nothing matched (the admin picks one by hand).
export function suggestCategorySlug(title: string, shopCategory: string): string | "skip" | null {
  for (const [re, slug] of SHOP_CATEGORY_RULES) if (re.test(shopCategory)) return slug;
  for (const [re, slug] of KEYWORD_RULES) if (re.test(title)) return slug;
  return null;
}

// --- Fetching ----------------------------------------------------------------

// Normalises "zalajuseklas.lv" / "https://www.zalajuseklas.lv/shop" to the
// shop's origin. Throws on anything that isn't a plain public http(s) host.
export function shopOrigin(input: string): string {
  const url = new URL(/^https?:\/\//i.test(input.trim()) ? input.trim() : `https://${input.trim()}`);
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("Only http(s) shops.");
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || /^\d+\.\d+\.\d+\.\d+$/.test(host) || host.endsWith(".local") || !host.includes(".")) {
    throw new Error("Enter the shop's public web address.");
  }
  return url.origin;
}

export async function fetchWooProducts(origin: string): Promise<WooProduct[]> {
  const products: WooProduct[] = [];
  for (let page = 1; page <= 20; page++) {
    const res = await fetch(`${origin}/wp-json/wc/store/v1/products?per_page=100&page=${page}`, {
      headers: { Accept: "application/json", "User-Agent": "lauks24.lv shop import" },
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) {
      throw new Error(
        res.status === 404 || res.status === 401 || res.status === 403
          ? "The shop's product list isn't publicly available (WooCommerce Store API is off or blocked)."
          : `The shop answered with HTTP ${res.status}.`,
      );
    }
    const batch = (await res.json()) as WooProduct[];
    if (!Array.isArray(batch)) throw new Error("The shop didn't return a product list.");
    products.push(...batch);
    const totalPages = Number(res.headers.get("x-wp-totalpages") ?? "1");
    if (page >= totalPages || batch.length === 0) break;
  }
  return products;
}
