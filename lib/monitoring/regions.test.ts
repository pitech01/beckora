import { describe, expect, it } from "vitest";
import { distinctRegions, effectiveMinRegions, singleRegionFallbackEnabled } from "./regions";

describe("probe location fallback", () => {
  it("is on only in Vercel production", () => {
    expect(singleRegionFallbackEnabled({ VERCEL_ENV: "production" })).toBe(true);
    expect(singleRegionFallbackEnabled({ VERCEL_ENV: "preview" })).toBe(false);
    expect(singleRegionFallbackEnabled({})).toBe(false);
  });

  it("lowers minRegions to 1 while fewer than 2 locations are active", () => {
    expect(effectiveMinRegions(2, 1, true)).toBe(1);
    expect(effectiveMinRegions(2, 0, true)).toBe(1);
    expect(effectiveMinRegions(2, 2, true)).toBe(2);
    expect(effectiveMinRegions(2, 1, false)).toBe(2);
    expect(effectiveMinRegions(1, 1, true)).toBe(1);
  });

  it("lists distinct regions", () => {
    expect(distinctRegions([{ region: "b" }, { region: "a" }, { region: "b" }])).toEqual(["a", "b"]);
  });
});
