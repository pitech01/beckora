import { describe, expect, it } from "vitest";
import { applyOverride, canonicalJson, evaluateMarket, evidenceHash, type EvaluateInput, type EvidenceCheck } from "./evaluate";
import { DEFAULT_RULE, DEMO_RULE } from "./rules";

const START = "2026-12-06T10:00:00.000Z";
const END = "2026-12-06T10:30:00.000Z";

function market(rule = DEMO_RULE): EvaluateInput["market"] {
  return { id: "m1", market_pda: "Pda111", question: "Down?", window_start: START, window_end: END, rule };
}

/** One check per minute from START; `pattern` is a string of u (up) / d (down). */
function checks(pattern: string, region = "lagos", offsetMin = 1): EvidenceCheck[] {
  return [...pattern].map((ch, i) => ({
    region,
    ok: ch === "u",
    status_code: ch === "u" ? 200 : 503,
    error: ch === "u" ? null : "HTTP 503",
    checked_at: new Date(Date.parse(START) + (i + offsetMin) * 60_000).toISOString(),
  }));
}

describe("evaluateMarket: probes", () => {
  it("resolves NO when failures never reach the consecutive threshold", () => {
    const ev = evaluateMarket({ market: market(), checks: checks("uuddudduu"), incidents: [] });
    expect(ev.outcome).toBe("NO");
    expect(ev.reasons).toEqual([]);
    expect(ev.probes?.regions[0]).toMatchObject({ failed: 4, longestFailureRun: 2, trippedAt: null });
  });

  it("resolves YES at the check that completes the run", () => {
    const c = checks("uudddu");
    const ev = evaluateMarket({ market: market(), checks: c, incidents: [] });
    expect(ev.outcome).toBe("YES");
    expect(ev.probes?.regions[0].trippedAt).toBe(c[4].checked_at);
    expect(ev.reasons[0]).toMatch(/1 probe location \(lagos\) recorded 3 consecutive/);
  });

  it("ignores checks outside the window", () => {
    const before = checks("ddd", "lagos", -5); // 09:56..09:58
    const ev = evaluateMarket({ market: market(), checks: [...before, ...checks("uu")], incidents: [] });
    expect(ev.outcome).toBe("NO");
    expect(ev.checks).toHaveLength(2);
  });

  it("needs minRegions tripped regions", () => {
    const rule = { ...DEFAULT_RULE, statusPage: undefined, probes: { consecutiveFailures: 2, minRegions: 2 } };
    const one = evaluateMarket({ market: market(rule), checks: [...checks("dd", "a"), ...checks("uu", "b")], incidents: [] });
    expect(one.outcome).toBe("NO");
    const two = evaluateMarket({ market: market(rule), checks: [...checks("dd", "a"), ...checks("udd", "b")], incidents: [] });
    expect(two.outcome).toBe("YES");
    expect(two.probes?.trippedRegions).toBe(2);
  });

  it("applies minRegions 1 under the single-location fallback and records it", () => {
    const rule = { ...DEFAULT_RULE, statusPage: undefined, probes: { consecutiveFailures: 2, minRegions: 2 } };
    const ev = evaluateMarket({ market: market(rule), checks: checks("udd", "vercel-iad1"), incidents: [], singleRegionFallback: { activeRegions: 1 } });
    expect(ev.outcome).toBe("YES");
    expect(ev.probes?.required).toEqual({ consecutiveFailures: 2, minRegions: 1 });
    expect(ev.probes?.fallback).toEqual({ ruleMinRegions: 2, activeRegions: 1 });
  });

  it("keeps the rule's minRegions when two locations are active", () => {
    const rule = { ...DEFAULT_RULE, statusPage: undefined, probes: { consecutiveFailures: 2, minRegions: 2 } };
    const ev = evaluateMarket({ market: market(rule), checks: checks("udd", "a"), incidents: [], singleRegionFallback: { activeRegions: 2 } });
    expect(ev.outcome).toBe("NO");
    expect(ev.probes?.fallback).toBeUndefined();
  });

  it("leaves the evidence hash unchanged when no fallback is applied", () => {
    const input = { market: market(), checks: checks("uudddu"), incidents: [] };
    expect(evidenceHash(evaluateMarket({ ...input, singleRegionFallback: { activeRegions: 3 } }))).toBe(evidenceHash(evaluateMarket(input)));
  });

  it("reports coverage against one check per minute", () => {
    const ev = evaluateMarket({ market: market(), checks: checks("uuuuu"), incidents: [] });
    expect(ev.probes?.regions[0].coverage).toBeCloseTo(5 / 30, 4);
  });

  it("resolves NO with no checks at all, and says so in the evidence", () => {
    const ev = evaluateMarket({ market: market(), checks: [], incidents: [] });
    expect(ev.outcome).toBe("NO");
    expect(ev.probes?.regions).toEqual([]);
  });
});

describe("evaluateMarket: status page", () => {
  const incident = (impact: "minor" | "major", started_at: string, resolved_at: string | null) => ({
    id: `inc-${impact}-${started_at}`,
    name: `${impact} outage`,
    impact,
    status: "resolved",
    started_at,
    resolved_at,
    url: null,
  });

  it("counts overlapping incidents at or above the minimum impact", () => {
    const ev = evaluateMarket({
      market: market(DEFAULT_RULE),
      checks: [],
      incidents: [
        incident("minor", "2026-12-06T10:05:00Z", "2026-12-06T10:10:00Z"),
        incident("major", "2026-12-06T09:00:00Z", "2026-12-06T10:01:00Z"), // overlaps start
        incident("major", "2026-12-06T11:00:00Z", null), // after window
      ],
    });
    expect(ev.outcome).toBe("YES");
    expect(ev.statusPage?.qualifying).toHaveLength(1);
    expect(ev.incidents).toHaveLength(2);
  });
});

describe("applyOverride", () => {
  it("replaces the outcome, records the rule's own outcome and changes the hash", () => {
    const ev = evaluateMarket({ market: market(), checks: checks("uuu"), incidents: [] });
    const over = applyOverride(ev, "YES", "  Probe network was down, provider confirmed outage by email ", "2026-12-06T11:00:00Z");
    expect(over.outcome).toBe("YES");
    expect(over.reasons).toEqual(["Admin override: Probe network was down, provider confirmed outage by email"]);
    expect(over.override).toEqual({
      ruleOutcome: "NO",
      reason: "Probe network was down, provider confirmed outage by email",
      at: "2026-12-06T11:00:00Z",
    });
    expect(over.checks).toBe(ev.checks);
    expect(evidenceHash(over)).not.toBe(evidenceHash(ev));
  });

  it("requires a real reason", () => {
    const ev = evaluateMarket({ market: market(), checks: [], incidents: [] });
    expect(() => applyOverride(ev, "NO", "   short ", "2026-12-06T11:00:00Z")).toThrow(/at least 10/);
  });
});

describe("evidenceHash", () => {
  it("is stable regardless of input order and key order", () => {
    const a = evaluateMarket({ market: market(), checks: [...checks("ud", "b"), ...checks("uu", "a")], incidents: [] });
    const b = evaluateMarket({ market: market(), checks: [...checks("uu", "a"), ...checks("ud", "b")].reverse(), incidents: [] });
    expect(evidenceHash(a)).toBe(evidenceHash(b));
    expect(evidenceHash(a)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("canonicalJson sorts keys at every level", () => {
    expect(canonicalJson({ b: 1, a: { d: [2, { z: 1, y: 0 }], c: null } })).toBe('{"a":{"c":null,"d":[2,{"y":0,"z":1}]},"b":1}');
  });
});
