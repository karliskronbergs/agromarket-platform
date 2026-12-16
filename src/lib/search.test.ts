import { describe, expect, it } from "vitest";
import { byRank, categoriesForStem, foldText, queryWords, rankListing, stemWord, type Search } from "./search";

const categories = [
  { id: "lop", parent_id: null, name_lv: "Lopkopība", name_en: "Livestock" },
  { id: "gala", parent_id: "lop", name_lv: "Gaļas liellopi", name_en: "Beef cattle" },
  { id: "piena", parent_id: "lop", name_lv: "Piena liellopi", name_en: "Dairy cattle" },
  { id: "bulli", parent_id: "gala", name_lv: "Vaislas buļļi", name_en: "Breeding bulls" },
  { id: "govis", parent_id: "gala", name_lv: "Vaislas govis un teles", name_en: "Breeding cows and heifers" },
  { id: "tech", parent_id: null, name_lv: "Lauksaimniecības tehnika", name_en: "Farm machinery" },
  { id: "trakt", parent_id: "tech", name_lv: "Traktori", name_en: "Tractors" },
  { id: "seeds", parent_id: null, name_lv: "Sēklas un graudi", name_en: "Seeds and grain" },
];

const stems = (q: string) => queryWords(q).map((w) => w.stem);
const cats = (q: string) => categoriesForStem(stems(q)[0], categories).sort();

describe("foldText / stemWord", () => {
  it("folds case and Latvian diacritics", () => {
    expect(foldText("  Gaļas Liellopi ")).toBe("galas liellopi");
    expect(foldText("Ķekava")).toBe("kekava");
  });

  it("cuts Latvian endings so word forms meet", () => {
    expect(stemWord("liellopi")).toBe(stemWord("liellopiem"));
    expect(stemWord("traktors")).toBe(stemWord("traktori"));
    expect(stemWord("seklas")).toBe(stemWord("seklu"));
    expect(stemWord("2020")).toBe("2020");
  });
});

describe("queryWords", () => {
  it("drops filler words and keeps the rest, stemmed", () => {
    expect(stems("Pārdodu lēti traktoru ar kausu")).toEqual([stemWord("traktoru"), stemWord("kausu")]);
  });

  it("returns nothing for a query of only filler", () => {
    expect(queryWords("pērku ar")).toEqual([]);
  });
});

describe("categoriesForStem", () => {
  it("finds a category from any word form, with everything under it", () => {
    expect(cats("liellopiem")).toEqual(["bulli", "gala", "govis", "piena"]);
    expect(cats("traktors")).toEqual(["trakt"]);
  });

  it("works without diacritics and in English", () => {
    expect(cats("seklas")).toEqual(["seeds"]);
    expect(cats("tractor")).toEqual(["trakt"]);
  });

  it("matches whole words, not letters inside other words", () => {
    // "teles" (heifers) must not match "Intensive"-style substrings or "tehnika".
    expect(cats("teles")).toEqual(["govis"]);
  });
});

describe("rankListing", () => {
  it("puts title/category matches before description-only ones", () => {
    const search: Search = {
      folded: true,
      words: [
        {
          stem: "liellop",
          rawStem: "liellop",
          categoryIds: new Set(["gala"]),
          profileIdsInCategory: new Set(),
          profileIdsInPlace: new Set(),
        },
      ],
    };
    const rows = [
      { title: "Zālāju maisījums", category_id: "seeds", profile_id: "p1" },
      { title: "Angus teles", category_id: "gala", profile_id: "p2" },
    ];
    expect(byRank(rows, (r) => rankListing(search, r)).map((r) => r.title)).toEqual(["Angus teles", "Zālāju maisījums"]);
  });
});
