import { describe, expect, it } from "vitest";
import { foldText, matchingCategoryIds } from "./search";

const categories = [
  { id: "lop", parent_id: null, name_lv: "Lopkopība", name_en: "Livestock" },
  { id: "gala", parent_id: "lop", name_lv: "Gaļas liellopi", name_en: "Beef cattle" },
  { id: "bulli", parent_id: "gala", name_lv: "Vaislas buļļi", name_en: "Breeding bulls" },
  { id: "tech", parent_id: null, name_lv: "Lauksaimniecības tehnika", name_en: "Farm machinery" },
];

describe("foldText", () => {
  it("lower-cases and folds Latvian diacritics", () => {
    expect(foldText("  Gaļas Liellopi ")).toBe("galas liellopi");
    expect(foldText("Ķiveļi")).toBe("kiveli");
  });
});

describe("matchingCategoryIds", () => {
  it("matches a category by part of its name, with its descendants", () => {
    expect(matchingCategoryIds("liellop", categories).sort()).toEqual(["bulli", "gala"]);
  });

  it("ignores diacritics and case", () => {
    expect(matchingCategoryIds("GALAS", categories).sort()).toEqual(["bulli", "gala"]);
  });

  it("matches English names too", () => {
    expect(matchingCategoryIds("machinery", categories)).toEqual(["tech"]);
  });

  it("matches a category named inside a longer query", () => {
    expect(matchingCategoryIds("pērku vaislas buļļi Dobelē", categories)).toEqual(["bulli"]);
  });

  it("needs at least 3 characters", () => {
    expect(matchingCategoryIds("ga", categories)).toEqual([]);
  });
});
