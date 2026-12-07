import { describe, expect, it } from "vitest";
import { groupListingsIntoSections } from "./listing-sections";

// Mirrors the real seeds tree: Sēklas › Zālāju sēklas › {maisījumi,
// stiebrzāles}, Sēklas › Krustzieži › {rutki, sinepes}, Sēklas › Nektāraugi
// › {facēlija, lupīnas}, Sēklas › Zaļmēslojumi (leaf).
const cats = [
  { id: "seeds", parent_id: null },
  { id: "grass", parent_id: "seeds" },
  { id: "mix", parent_id: "grass" },
  { id: "stiebr", parent_id: "grass" },
  { id: "cruc", parent_id: "seeds" },
  { id: "rutki", parent_id: "cruc" },
  { id: "sinepes", parent_id: "cruc" },
  { id: "nekt", parent_id: "seeds" },
  { id: "fac", parent_id: "nekt" },
  { id: "lup", parent_id: "nekt" },
  { id: "zalm", parent_id: "seeds" },
];
const L = (n: number, cat: string) => Array.from({ length: n }, (_, i) => ({ id: `${cat}-${i}`, category_id: cat }));

describe("groupListingsIntoSections", () => {
  it("keeps big categories and rolls small ones into their parent", () => {
    const sections = groupListingsIntoSections(
      [...L(5, "mix"), ...L(3, "stiebr"), ...L(1, "rutki"), ...L(2, "sinepes"), ...L(1, "fac"), ...L(1, "lup"), ...L(3, "zalm")],
      cats,
    );
    expect(sections.map((s) => [s.categoryId, s.listingIds.length])).toEqual([
      ["mix", 5],
      ["stiebr", 3],
      ["cruc", 3],
      ["zalm", 3],
      ["seeds", 2], // facēlija + lupīnas: "Nektāraugi" (2) was still too small
    ]);
  });
  it("keeps sibling shelves together (the real Ķiveļi tree)", () => {
    const tree = [
      { id: "seeds", parent_id: null },
      { id: "grass", parent_id: "seeds" },
      { id: "mixes", parent_id: "grass" },
      { id: "mow", parent_id: "mixes" },
      { id: "graze", parent_id: "mixes" },
      { id: "both", parent_id: "mixes" },
      { id: "stiebr", parent_id: "grass" },
      { id: "tauri", parent_id: "grass" },
      { id: "paksa", parent_id: "seeds" },
      { id: "zalm", parent_id: "seeds" },
    ];
    const sections = groupListingsIntoSections(
      [...L(24, "mow"), ...L(7, "graze"), ...L(3, "both"), ...L(9, "stiebr"), ...L(8, "tauri"), ...L(6, "paksa"), ...L(4, "zalm")],
      tree,
    );
    expect(sections.map((s) => s.categoryId)).toEqual(["mow", "graze", "both", "stiebr", "tauri", "paksa", "zalm"]);
  });
  it("never loses a listing and ignores unknown categories", () => {
    const input = [...L(2, "mix"), ...L(1, "rutki"), { id: "x", category_id: null }, { id: "y", category_id: "gone" }];
    const total = groupListingsIntoSections(input, cats).reduce((n, s) => n + s.listingIds.length, 0);
    expect(total).toBe(3);
  });
  it("a single small root group stays as is", () => {
    expect(groupListingsIntoSections(L(2, "seeds"), cats)).toEqual([{ categoryId: "seeds", listingIds: ["seeds-0", "seeds-1"] }]);
  });
});
