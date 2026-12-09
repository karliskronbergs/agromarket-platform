import { describe, expect, it } from "vitest";
import { fetchAllByIds, fetchAllRows } from "./fetch-all";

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

describe("fetchAllByIds", () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `id-${i}`);

  it("splits a long id list into chunks and returns every row once", async () => {
    const seen: number[] = [];
    const rows = await fetchAllByIds(ids(1000), async (chunk) => {
      seen.push(chunk.length);
      return { data: chunk.map((id) => ({ id })) };
    });
    expect(rows).toHaveLength(1000);
    expect(new Set(rows.map((r) => r.id)).size).toBe(1000);
    expect(Math.max(...seen)).toBe(150);
    expect(seen.reduce((a, b) => a + b, 0)).toBe(1000);
  });

  it("drops empty and duplicate ids, and makes no request for none", async () => {
    let calls = 0;
    const page = async (chunk: string[]) => {
      calls++;
      return { data: chunk };
    };
    expect(await fetchAllByIds(["a", "a", null, undefined, "", "b"], page)).toEqual(["a", "b"]);
    expect(calls).toBe(1);
    calls = 0;
    expect(await fetchAllByIds([], page)).toEqual([]);
    expect(calls).toBe(0);
  });

  it("pages a chunk whose rows pass the 1000 cap", async () => {
    // each id has 20 rows: 150 ids -> 3000 rows in one chunk
    const rows = await fetchAllByIds(ids(150), async (chunk, from, to) => {
      const all = chunk.flatMap((id) => Array.from({ length: 20 }, (_, k) => `${id}/${k}`));
      return { data: all.slice(from, to + 1) };
    });
    expect(rows).toHaveLength(3000);
  });

  it("runs at most `concurrency` chunks at once", async () => {
    let running = 0;
    let peak = 0;
    await fetchAllByIds(
      ids(1000),
      async (chunk) => {
        running++;
        peak = Math.max(peak, running);
        await new Promise((r) => setTimeout(r, 5));
        running--;
        return { data: chunk };
      },
      { chunkSize: 100, concurrency: 3 },
    );
    expect(peak).toBe(3);
  });
});
