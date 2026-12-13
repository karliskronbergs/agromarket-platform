import { describe, expect, it } from "vitest";
import { industryColumns } from "./industry-grid";

describe("industryColumns", () => {
  it("keeps today's five on one row on laptops and up", () => {
    expect(industryColumns(5)).toEqual({ md: 3, lg: 5, xl: 5 });
  });

  it("fits up to 8 on one row on wide screens", () => {
    expect(industryColumns(7).xl).toBe(7);
    expect(industryColumns(8).xl).toBe(8);
  });

  it("splits rows evenly instead of leaving one tile alone", () => {
    expect(industryColumns(7).lg).toBe(4); // 4 + 3
    expect(industryColumns(7).md).toBe(4); // 4 + 3
    expect(industryColumns(9).xl).toBe(5); // 5 + 4
    expect(industryColumns(10).xl).toBe(5); // 5 + 5
    expect(industryColumns(13).lg).toBe(5); // 5 + 4 + 4
  });

  it("handles few or no categories", () => {
    expect(industryColumns(2)).toEqual({ md: 2, lg: 2, xl: 2 });
    expect(industryColumns(0)).toEqual({ md: 1, lg: 1, xl: 1 });
  });
});
