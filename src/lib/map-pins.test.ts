import { describe, expect, it } from "vitest";
import { clusterLabel, clusterSize } from "./map-pins";

describe("clusterSize", () => {
  it("has three sizes and never grows past the largest", () => {
    expect(clusterSize(2)).toBe("sm");
    expect(clusterSize(9)).toBe("sm");
    expect(clusterSize(10)).toBe("md");
    expect(clusterSize(49)).toBe("md");
    expect(clusterSize(50)).toBe("lg");
    expect(clusterSize(100_000)).toBe("lg");
  });
});

describe("clusterLabel", () => {
  it("shows the count up to 999", () => {
    expect(clusterLabel(9)).toBe("9");
    expect(clusterLabel(999)).toBe("999");
  });
  it("shortens thousands so it fits the bubble", () => {
    expect(clusterLabel(1000)).toBe("1k+");
    expect(clusterLabel(1999)).toBe("1k+");
    expect(clusterLabel(12_400)).toBe("12k+");
  });
});
