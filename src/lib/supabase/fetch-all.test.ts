import { describe, expect, it } from "vitest";
import { fetchAllRows } from "./fetch-all";

// A fake table of n rows served in ranges, like PostgREST.
function table(n: number) {
  const calls: [number, number][] = [];
  const page = async (from: number, to: number) => {
    calls.push([from, to]);
    const data = Array.from({ length: Math.max(0, Math.min(to, n - 1) - from + 1) }, (_, i) => from + i);
    return { data };
  };
  return { page, calls };
}

describe("fetchAllRows", () => {
  it("reads past the 1000-row cap", async () => {
    const { page, calls } = table(2500);
    const rows = await fetchAllRows(page);
    expect(rows).toHaveLength(2500);
    expect(rows[2499]).toBe(2499);
    expect(calls).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ]);
  });

  it("stops after one request for a small result", async () => {
    const { page, calls } = table(12);
    expect(await fetchAllRows(page)).toHaveLength(12);
    expect(calls).toHaveLength(1);
  });

  it("asks once more when the total is an exact multiple", async () => {
    const { page, calls } = table(1000);
    expect(await fetchAllRows(page)).toHaveLength(1000);
    expect(calls).toHaveLength(2);
  });

  it("stops at the safety maximum", async () => {
    const { page } = table(50_000);
    expect(await fetchAllRows(page, { max: 3000 })).toHaveLength(3000);
  });

  it("treats a failed page (no data) as the end", async () => {
    const rows = await fetchAllRows(async () => ({ data: null }));
    expect(rows).toEqual([]);
  });
});
