import { describe, expect, it } from "vitest";
import { makeListingAttributeFilter } from "./attributes";

const categories = [
  { id: "seeds", slug: "seklas-un-graudi", parent_id: null },
  { id: "wheat", slug: "kviesi", parent_id: "seeds" },
  { id: "tech", slug: "lauksaimnicibas-tehnika", parent_id: null },
  { id: "tractors", slug: "traktori", parent_id: "tech" },
  { id: "hay", slug: "siens", parent_id: null },
  { id: "bulls", slug: "vaislas-bulli", parent_id: null },
];
const badge = (icon: string) => ({ icon, name_lv: icon, name_en: icon });
const all = ["leaf", "medal", "grain", "wrench", "star", "future"].map(badge);
const filter = makeListingAttributeFilter(categories);
const icons = (listing: Parameters<typeof filter>[1]) => filter(all, listing).map((a) => a.icon);

describe("makeListingAttributeFilter", () => {
  it("shows no seller badges on a buy listing", () => {
    expect(icons({ listingType: "buy", categoryId: "bulls", organicCertified: true, breed: "angus" })).toEqual([]);
  });
  it("hay without breed or organic flag gets nothing (no pedigree-farm badge)", () => {
    expect(icons({ listingType: "sell", categoryId: "hay", organicCertified: false, breed: null })).toEqual([]);
  });
  it("organic only when the listing is organic; pedigree only with a real breed", () => {
    expect(icons({ listingType: "sell", categoryId: "bulls", organicCertified: true, breed: "angus" })).toEqual(["leaf", "medal"]);
    expect(icons({ listingType: "sell", categoryId: "bulls", organicCertified: false, breed: "other" })).toEqual([]);
  });
  it("seed grower only on seeds, warranty/dealer only on equipment & machinery", () => {
    expect(icons({ listingType: "sell", categoryId: "wheat", organicCertified: false })).toEqual(["grain"]);
    expect(icons({ listingType: "sell", categoryId: "tractors", organicCertified: false })).toEqual(["wrench", "star"]);
  });
});
