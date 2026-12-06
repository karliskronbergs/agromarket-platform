import { describe, expect, it } from "vitest";
import { catalogHref, categoryMapPath, resolveSubcategoryPath } from "./categories";

const cats = [
  { id: "r", slug: "lopkopiba", parent_id: null },
  { id: "a", slug: "dzivnieki", parent_id: "r" },
  { id: "b", slug: "galas-liellopi", parent_id: "a" },
  { id: "c", slug: "vaislas-bulli", parent_id: "b" },
  { id: "r2", slug: "dazadi", parent_id: null },
  { id: "x", slug: "citi", parent_id: "r2" },
];

describe("categoryMapPath", () => {
  it("gives a root category its one-segment path", () => {
    expect(categoryMapPath(cats, "r", "sell")).toBe("/map/sell/lopkopiba");
  });
  it("gives a deep subcategory root slug + its own slug", () => {
    expect(categoryMapPath(cats, "c", "buy")).toBe("/map/buy/lopkopiba/vaislas-bulli");
    expect(categoryMapPath(cats, "a", "profiles")).toBe("/map/profiles/lopkopiba/dzivnieki");
  });
  it("returns null for unknown ids or missing slugs", () => {
    expect(categoryMapPath(cats, "nope", "sell")).toBeNull();
    expect(categoryMapPath([{ id: "q", parent_id: null }], "q", "sell")).toBeNull();
  });
});

describe("resolveSubcategoryPath", () => {
  it("resolves a subcategory under its own root", () => {
    expect(resolveSubcategoryPath(cats, "lopkopiba", "vaislas-bulli")).toEqual({ root: cats[0], sub: cats[3] });
  });
  it("rejects a subcategory under the wrong root", () => {
    expect(resolveSubcategoryPath(cats, "dazadi", "vaislas-bulli")).toBeNull();
  });
  it("rejects a root slug used as the sub segment and unknown slugs", () => {
    expect(resolveSubcategoryPath(cats, "lopkopiba", "dazadi")).toBeNull();
    expect(resolveSubcategoryPath(cats, "lopkopiba", "nope")).toBeNull();
  });
});

describe("catalogHref", () => {
  it("puts a root category in the path, keeps other filters as query", () => {
    expect(catalogHref(cats, { mode: "buy", category: "r", region: "LV-026" })).toEqual({
      pathname: "/sludinajumi/buy/lopkopiba",
      query: { region: "LV-026" },
    });
  });
  it("gives a single subcategory its own path", () => {
    expect(catalogHref(cats, { mode: "sell", category: "r", subcategories: "c" })).toEqual({
      pathname: "/sludinajumi/sell/lopkopiba/vaislas-bulli",
      query: {},
    });
  });
  it("keeps several subcategories as a query on the root path", () => {
    expect(catalogHref(cats, { category: "r", subcategories: "a,c" })).toEqual({
      pathname: "/sludinajumi/sell/lopkopiba",
      query: { subcategories: "a,c" },
    });
  });
  it("falls back to the plain catalog with no category", () => {
    expect(catalogHref(cats, { mode: "profiles", region: "LV-026" })).toEqual({
      pathname: "/sludinajumi",
      query: { mode: "profiles", region: "LV-026" },
    });
  });
});
