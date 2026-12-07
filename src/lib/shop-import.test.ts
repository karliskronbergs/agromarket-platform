import { describe, expect, it } from "vitest";
import { buildDescription, htmlToText, parsePriceInfo, shopOrigin, suggestCategorySlug, toCandidate, type WooProduct } from "./shop-import";

const product = (over: Partial<WooProduct> = {}): WooProduct => ({
  id: 832,
  name: "Ragainie vanagnadziņi",
  permalink: "https://www.zalajuseklas.lv/product/ragainie-vanagnadzini/",
  short_description: "<p>Daudzgadīgs tauriņziedis lopbarības zālājiem.</p>",
  description: "<p>Izsēja 25&#8211;30 kg/ha</p><ul><li>Sarkanā auzene — 40%</li><li>Aitu auzene — 10%</li></ul>",
  prices: { price: "1590", currency_code: "EUR", currency_minor_unit: 2 },
  price_html: '<span>15,90&nbsp;&euro;</span> / kg bez PVN<span>19,24&nbsp;&euro; / kg ar PVN</span>',
  images: [{ src: "https://www.zalajuseklas.lv/img.jpg" }],
  categories: [{ id: 49, name: "Citas sēklas", slug: "citas-seklas" }],
  is_in_stock: true,
  is_purchasable: true,
  add_to_cart: { minimum: 5, multiple_of: 5 },
  ...over,
});

describe("htmlToText", () => {
  it("keeps paragraphs and list items as lines and decodes entities", () => {
    expect(htmlToText("<p>Izsēja 25&#8211;30 kg/ha</p><ul><li>A — 40%</li><li>B&nbsp;— 60%</li></ul>")).toBe(
      "Izsēja 25–30 kg/ha\n\n• A — 40%\n• B — 60%",
    );
  });
  it("keeps list items single-spaced when each is wrapped in a <p>", () => {
    expect(htmlToText("<ul><li><p>A — 40%</p></li><li><p>B — 60%</p></li></ul>")).toBe("• A — 40%\n• B — 60%");
  });
  it("handles empty input", () => {
    expect(htmlToText(null)).toBe("");
  });
});

describe("parsePriceInfo", () => {
  it("reads per-kg and excl. VAT from the price html", () => {
    expect(parsePriceInfo(product().price_html)).toEqual({ unit: "kg", plusVat: true });
  });
  it("defaults to no unit and VAT included", () => {
    expect(parsePriceInfo("<span>12,00 €</span>")).toEqual({ unit: null, plusVat: false });
  });
});

describe("buildDescription / toCandidate", () => {
  it("joins short + full text and adds the minimum order", () => {
    const d = buildDescription(product(), "kg");
    expect(d).toContain("Daudzgadīgs tauriņziedis lopbarības zālājiem.");
    expect(d).toContain("• Sarkanā auzene — 40%");
    expect(d.endsWith("Min. pasūtījums 5 kg.")).toBe(true);
  });
  it("maps a product to listing fields", () => {
    expect(toCandidate(product())).toMatchObject({
      externalId: "832",
      title: "Ragainie vanagnadziņi",
      price: 15.9,
      priceUnit: "kg",
      plusVat: true,
      imageUrl: "https://www.zalajuseklas.lv/img.jpg",
      shopCategory: "Citas sēklas",
      inStock: true,
    });
  });
});

describe("suggestCategorySlug", () => {
  it("uses the shop category when it decides on its own", () => {
    expect(suggestCategorySlug("SK2 Pro", "Lopkopībai — pļaušanai")).toBe("zalaju-maisijumi-plausanai");
    expect(suggestCategorySlug("Intensive G", "Lopkopībai — ganīšanai")).toBe("zalaju-maisijumi-ganisanai");
    expect(suggestCategorySlug("Kombi S", "Pļaušanai un ganīšanai")).toBe("zalaju-maisijumi-plausanai-un-ganisanai");
    expect(suggestCategorySlug("Kāds maisījums", "Citas sēklas")).toBeNull();
    expect(suggestCategorySlug("Baltais āboliņš", "Āboliņi")).toBe("taurinziezi");
    expect(suggestCategorySlug("Industriāls", "Apzaļumošanai")).toBe("skip");
    expect(suggestCategorySlug("Sinepes", "Zaļmēslojumam")).toBe("zalmeslojumi");
  });
  it("falls back to keywords in the name for mixed categories", () => {
    expect(suggestCategorySlug("Ragainie vanagnadziņi", "Citas sēklas")).toBe("taurinziezi");
    expect(suggestCategorySlug("Zirņi", "Citas sēklas")).toBe("citas-seklas");
    expect(suggestCategorySlug("Facēlija", "Citas sēklas")).toBe("facelija");
    expect(suggestCategorySlug("Viengadīgā airene", "Citas sēklas")).toBe("stiebrzales");
    expect(suggestCategorySlug("Sarkanā auzene", "Citas sēklas")).toBe("stiebrzales");
    expect(suggestCategorySlug("Esparsete", "Citas sēklas")).toBe("esparsete");
    expect(suggestCategorySlug("Sakņu redīss", "Citas sēklas")).toBe("citi-krustziezi");
    expect(suggestCategorySlug("Lini", "Citas sēklas")).toBe("citas-seklas");
    expect(suggestCategorySlug("AU-VEL", "Citas sēklas")).toBeNull();
  });
});

describe("shopOrigin", () => {
  it("normalises addresses", () => {
    expect(shopOrigin("zalajuseklas.lv")).toBe("https://zalajuseklas.lv");
    expect(shopOrigin("https://www.zalajuseklas.lv/shop/")).toBe("https://www.zalajuseklas.lv");
  });
  it("rejects local or odd hosts", () => {
    expect(() => shopOrigin("localhost:3000")).toThrow();
    expect(() => shopOrigin("http://127.0.0.1")).toThrow();
  });
});
