import { describe, expect, it } from "vitest";
import { FALLBACK_YES, openingLabel, openingOdds } from "./opening";

const DAY = 86_400_000;
const now = new Date("2026-12-07T00:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * DAY).toISOString();
const inc = (days: number, impact = "minor") => ({ impact, started_at: ago(days) });

describe("openingOdds", () => {
  it("falls back to 25% with fewer than 5 incidents", () => {
    const b = openingOdds({ incidents: [inc(90, "major"), inc(60), inc(30)], now, windowMs: 10 * DAY, minImpact: "major" });
    expect(b).toMatchObject({ yes: FALLBACK_YES, method: "too-few-incidents", incidents: 3 });
  });

  it("falls back to 25% when the history is shorter than one window", () => {
    const b = openingOdds({ incidents: [1, 2, 3, 4, 5, 6].map((d) => inc(d, "major")), now, windowMs: 25 * DAY, minImpact: "major" });
    expect(b).toMatchObject({ yes: FALLBACK_YES, method: "history-too-short", incidents: 6, windows: 0 });
  });

  it("counts the share of sliding windows containing a qualifying incident", () => {
    // History starts 100 days ago; one major incident 50 days ago; 10-day windows.
    const incidents = [inc(100), inc(80), inc(50, "major"), inc(30), inc(20), inc(5, "critical")];
    const b = openingOdds({ incidents, now, windowMs: 10 * DAY, minImpact: "major" });
    expect(b.method).toBe("history");
    // Window starts every 6h from day -100 to day -10: 361 windows.
    expect(b.windows).toBe(361);
    // Windows containing day -50: starts in (-60, -50] → 40 starts; day -5 is past the last start but
    // windows starting in (-15, -10] contain it → 20 more starts (incl. -10 itself).
    expect(b.hits).toBe(40 + 20);
    expect(b.yes).toBeCloseTo(60 / 361, 5);
  });

  it("ignores incidents below the minimum impact and clamps to 5%..90%", () => {
    const minorsOnly = openingOdds({ incidents: [100, 80, 60, 40, 20].map((d) => inc(d)), now, windowMs: 10 * DAY, minImpact: "major" });
    expect(minorsOnly.hits).toBe(0);
    expect(minorsOnly.yes).toBe(0.05);
    const everyWeek = Array.from({ length: 20 }, (_, i) => inc(i * 5 + 1, "major"));
    expect(openingOdds({ incidents: everyWeek, now, windowMs: 10 * DAY, minImpact: "major" }).yes).toBe(0.9);
  });

  it("describes the basis in plain language", () => {
    const b = openingOdds({ incidents: [inc(100), inc(80), inc(50, "major"), inc(30), inc(20)], now, windowMs: 10 * DAY, minImpact: "major" });
    expect(openingLabel(b, (iso) => iso.slice(0, 10))).toMatch(/^Opening odds of 11% based on 5 incidents since 2026-08-29: 40 of 361 past 10-day windows/);
  });
});
