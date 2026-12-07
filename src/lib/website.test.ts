import { describe, expect, it } from "vitest";
import { websiteLink } from "./website";

describe("websiteLink", () => {
  it("adds https and shortens the label", () => {
    expect(websiteLink("zalajuseklas.lv")).toEqual({ href: "https://zalajuseklas.lv/", label: "zalajuseklas.lv" });
    expect(websiteLink(" https://www.zalajuseklas.lv/ ")).toEqual({ href: "https://www.zalajuseklas.lv/", label: "zalajuseklas.lv" });
    expect(websiteLink("http://example.lv/veikals/")).toEqual({ href: "http://example.lv/veikals/", label: "example.lv/veikals" });
  });
  it("rejects non-web values", () => {
    expect(websiteLink("javascript:alert(1)")).toBeNull();
    expect(websiteLink("nav")).toBeNull();
    expect(websiteLink("")).toBeNull();
    expect(websiteLink(null)).toBeNull();
  });
});
