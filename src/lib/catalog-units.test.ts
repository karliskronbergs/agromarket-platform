import { describe, expect, it } from "vitest";
import { buildCatalogUnits, pageNumbers, paginate } from "./catalog-units";

const tree = [
  { id: "seeds", parent_id: null },
  { id: "grass", parent_id: "seeds" },
  { id: "mow", parent_id: "grass" },
  { id: "stiebr", parent_id: "grass" },
  { id: "cruc", parent_id: "seeds" },
  { id: "rutki", parent_id: "cruc" },
  { id: "sinepes", parent_id: "cruc" },
  { id: "cattle", parent_id: null },
];
const rows = (n: number, profile: string, cat: string) =>
  Array.from({ length: n }, (_, i) => ({ id: `${profile}-${cat}-${i}`, profile_id: profile, category_id: cat }));

describe("buildCatalogUnits", () => {
  it("turns a big seller's shelves into group cards, keeps small sets as cards", () => {
    const input = [...rows(6, "shop", "mow"), ...rows(4, "shop", "stiebr"), ...rows(1, "shop", "rutki"), ...rows(2, "shop", "sinepes"), ...rows(2, "farm", "cattle")];
    const units = buildCatalogUnits(input, tree, { group: true });
    expect(units.map((u) => (u.kind === "group" ? `G:${u.categoryId}:${u.listingIds.length}` : u.id))).toEqual([
      "G:mow:6",
      "G:stiebr:4",
      "G:cruc:3", // 1 Rutki + 2 Sinepes roll up into Krustzieži
      "farm-cattle-0", // 2 listings: too few for a group
      "farm-cattle-1",
    ]);
  });
  it("keeps a seller with only a couple of listings as plain cards", () => {
    const units = buildCatalogUnits(rows(2, "farm", "cattle"), tree, { group: true });
    expect(units.map((u) => u.kind)).toEqual(["listing", "listing"]);
  });
  it("places each card at its newest listing", () => {
    const input = [...rows(1, "farm", "cattle"), ...rows(5, "shop", "mow"), ...rows(1, "farm2", "cattle")];
    const units = buildCatalogUnits(input, tree, { group: true });
    expect(units.map((u) => (u.kind === "group" ? "G" : u.id))).toEqual(["farm-cattle-0", "G", "farm2-cattle-0"]);
  });
  it("never loses a listing", () => {
    const input = [...rows(9, "shop", "mow"), ...rows(3, "shop", "rutki"), { id: "x", profile_id: "shop", category_id: null }];
    const units = buildCatalogUnits(input, tree, { group: true });
    const ids = units.flatMap((u) => (u.kind === "group" ? u.listingIds : [u.id]));
    expect(ids.sort()).toEqual(input.map((r) => r.id).sort());
  });
  it("lists everything one by one when grouping is off", () => {
    const input = rows(6, "shop", "mow");
    expect(buildCatalogUnits(input, tree, { group: false })).toHaveLength(6);
  });
});

describe("paginate / pageNumbers", () => {
  it("slices pages and flags pages past the end", () => {
    const items = Array.from({ length: 50 }, (_, i) => i);
    expect(paginate(items, 2, 24)).toMatchObject({ items: items.slice(24, 48), page: 2, pageCount: 3, outOfRange: false });
    expect(paginate(items, 4, 24).outOfRange).toBe(true);
    expect(paginate([], 1, 24)).toMatchObject({ pageCount: 1, outOfRange: false });
  });
  it("shows first, last and neighbours", () => {
    expect(pageNumbers(1, 3)).toEqual([1, 2, 3]);
    expect(pageNumbers(5, 10)).toEqual([1, null, 4, 5, 6, null, 10]);
    expect(pageNumbers(3, 10)).toEqual([1, 2, 3, 4, null, 10]);
  });
});
