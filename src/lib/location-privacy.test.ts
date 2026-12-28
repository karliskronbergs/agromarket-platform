import { describe, expect, it } from "vitest";
import { blurCoords, parseLocationMode } from "./location-privacy";

describe("blurCoords", () => {
  it("puts nearby points on the same cell centre", () => {
    const a = blurCoords(56.6101, 23.2102);
    const b = blurCoords(56.6349, 23.2799);
    expect(a).toEqual(b);
    expect(a).toEqual({ lat: 56.625, lng: 23.24 });
  });
  it("moves the point by at most half a cell", () => {
    const p = { lat: 56.9496, lng: 24.1052 };
    const q = blurCoords(p.lat, p.lng);
    expect(Math.abs(q.lat - p.lat)).toBeLessThanOrEqual(0.025);
    expect(Math.abs(q.lng - p.lng)).toBeLessThanOrEqual(0.04);
  });
});

describe("parseLocationMode", () => {
  it("defaults anything unknown to exact", () => {
    expect(parseLocationMode("approx")).toBe("approx");
    expect(parseLocationMode("hidden")).toBe("hidden");
    expect(parseLocationMode(null)).toBe("exact");
    expect(parseLocationMode("whatever")).toBe("exact");
  });
});
