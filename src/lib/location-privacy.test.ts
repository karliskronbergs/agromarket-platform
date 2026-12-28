import { describe, expect, it } from "vitest";
import { blurCoords, parseLocationMode, resolveLocation } from "./location-privacy";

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

describe("resolveLocation", () => {
  const P = { lat: 56.6101, lng: 23.2102 };
  const G = { ...P, regionName: "Dobeles novads", regionCode: "LV-026" };
  const region = { name: "Dobeles novads", code: "LV-026" };
  function run(o: Partial<Parameters<typeof resolveLocation>[0]>, geo: typeof G | null = G) {
    let calls = 0;
    const result = resolveLocation({
      addressChanged: false,
      previousMode: "exact",
      mode: "exact",
      stored: P,
      storedRegion: region,
      lookup: async () => (calls++, geo),
      ...o,
    });
    return result.then((r) => ({ r, calls }));
  }

  it("ordinary save keeps the point and doesn't look up", async () => {
    expect(await run({})).toEqual({ r: { point: P, regionName: region.name, regionCode: region.code }, calls: 0 });
  });
  it("approx resave keeps the blurred point without a lookup, even with OpenStreetMap down", async () => {
    const blurred = blurCoords(P.lat, P.lng);
    const { r, calls } = await run({ previousMode: "approx", mode: "approx", stored: blurred }, null);
    expect(calls).toBe(0);
    expect(r).toMatchObject({ point: blurred });
  });
  it("exact -> approx blurs the stored point without a lookup", async () => {
    const { r, calls } = await run({ mode: "approx" });
    expect(calls).toBe(0);
    expect(r).toMatchObject({ point: blurCoords(P.lat, P.lng) });
  });
  it("approx -> exact looks the address up again", async () => {
    const { r, calls } = await run({ previousMode: "approx", mode: "exact", stored: blurCoords(P.lat, P.lng) });
    expect(calls).toBe(1);
    expect(r).toMatchObject({ point: P });
  });
  it("approx -> exact with the lookup failing changes nothing", async () => {
    expect((await run({ previousMode: "approx", mode: "exact", stored: blurCoords(P.lat, P.lng) }, null)).r).toBe("unchanged");
  });
  it("hidden stores no point and keeps the municipality", async () => {
    const { r, calls } = await run({ mode: "hidden" });
    expect(calls).toBe(0);
    expect(r).toEqual({ point: null, regionName: region.name, regionCode: region.code });
  });
  it("hidden -> approx looks up and blurs", async () => {
    const { r, calls } = await run({ previousMode: "hidden", mode: "approx", stored: null });
    expect(calls).toBe(1);
    expect(r).toMatchObject({ point: blurCoords(P.lat, P.lng) });
  });
  it("a changed address is looked up; failing, the profile is saved off the map", async () => {
    expect((await run({ addressChanged: true }, null)).r).toEqual({ point: null, regionName: null, regionCode: null });
  });
  it("no point yet retries the lookup", async () => {
    const { r, calls } = await run({ stored: null });
    expect(calls).toBe(1);
    expect(r).toMatchObject({ point: P });
  });
  it("approx never stores the exact point", async () => {
    const { r } = await run({ addressChanged: true, mode: "approx" });
    expect(r).not.toBe("unchanged");
    if (r !== "unchanged") expect(r.point).not.toEqual(P);
  });
});
