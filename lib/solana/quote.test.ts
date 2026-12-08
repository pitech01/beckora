import { describe, expect, it } from "vitest";
import { minOutput, priceImpact } from "./quote";

describe("priceImpact", () => {
  it("is zero when the average fill equals the current price", () => {
    // 10 USDC in, 0.2 fee, 19.6 tokens out at 0.5 → avg ex-fee 0.5
    expect(priceImpact(0.5, { out: 19_600_000, fee: 200_000 }, 10_000_000)).toBeCloseTo(0, 6);
  });

  it("measures how much worse the average fill is than the current price", () => {
    // 9.8 USDC after fee buys 17.5 tokens: avg 0.56 vs spot 0.5 → 12%
    expect(priceImpact(0.5, { out: 17_500_000, fee: 200_000 }, 10_000_000)).toBeCloseTo(0.12, 6);
  });

  it("returns 0 for empty quotes instead of dividing by zero", () => {
    expect(priceImpact(0.5, { out: 0, fee: 0 }, 10_000_000)).toBe(0);
    expect(priceImpact(0, { out: 1, fee: 0 }, 10)).toBe(0);
  });
});

describe("minOutput", () => {
  it("applies the slippage tolerance", () => {
    expect(minOutput({ out: 1_000_000, fee: 0, avgPrice: 0 })).toBe(990_000);
    expect(minOutput({ out: 1_000_000, fee: 0, avgPrice: 0 }, 500)).toBe(950_000);
  });
});
