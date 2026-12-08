import { createHash } from "node:crypto";
import type { Check, Impact, Incident } from "@/lib/db/types";
import { effectiveMinRegions } from "@/lib/monitoring/regions";
import type { OutageRule } from "./rules";

/**
 * Pure rule evaluation: same market + same data → same evidence → same hash.
 * Anyone can rebuild the evidence from the public checks/incidents tables and
 * compare its hash with the one written on-chain in the resolution memo.
 */

export const EVIDENCE_VERSION = 1;

/** Expected probe cadence, used only to report coverage (never to decide the outcome). */
const EXPECTED_INTERVAL_MS = 60_000;

const IMPACT_RANK: Record<Impact, number> = { none: 0, minor: 1, major: 2, critical: 3 };

export type EvidenceCheck = Pick<Check, "region" | "ok" | "status_code" | "error" | "checked_at">;
export type EvidenceIncident = Pick<Incident, "id" | "name" | "impact" | "status" | "started_at" | "resolved_at" | "url">;

export interface RegionResult {
  region: string;
  checks: number;
  failed: number;
  /** Share of the expected one-per-minute checks that were recorded (0..1). */
  coverage: number;
  longestFailureRun: number;
  /** checked_at of the check that completed the first qualifying run, if any. */
  trippedAt: string | null;
}

export interface Evidence {
  version: typeof EVIDENCE_VERSION;
  market: { id: string; pda: string | null; question: string; windowStart: string; windowEnd: string; rule: OutageRule };
  outcome: "YES" | "NO";
  /** One plain-English line per condition that was met (empty for NO). */
  reasons: string[];
  probes: {
    /** The probe condition actually applied (minRegions may be lowered by `fallback`). */
    required: OutageRule["probes"] | null;
    regions: RegionResult[];
    trippedRegions: number;
    /** Present when production applied minRegions 1 because fewer than 2 locations were active. */
    fallback?: { ruleMinRegions: number; activeRegions: number };
  } | null;
  statusPage: { minImpact: Impact; qualifying: EvidenceIncident[] } | null;
  checks: EvidenceCheck[];
  incidents: EvidenceIncident[];
  /** Set when an admin overrode the rule's outcome; part of the hashed evidence. */
  override?: { ruleOutcome: "YES" | "NO"; reason: string; at: string };
}

/**
 * Admin override (PRD §4, §12.6): keeps everything the rule saw, records what
 * the rule would have decided, and replaces the outcome with the admin's.
 */
export function applyOverride(evidence: Evidence, outcome: "YES" | "NO", reason: string, at: string): Evidence {
  const text = reason.trim();
  if (text.length < 10) throw new Error("Give a reason of at least 10 characters");
  return {
    ...evidence,
    outcome,
    reasons: [`Admin override: ${text}`],
    override: { ruleOutcome: evidence.outcome, reason: text, at },
  };
}

export interface EvaluateInput {
  market: { id: string; market_pda: string | null; question: string; window_start: string; window_end: string; rule: OutageRule };
  checks: EvidenceCheck[];
  incidents: EvidenceIncident[];
  /** Probe locations active at resolution time, when the single-location fallback is enabled (production). */
  singleRegionFallback?: { activeRegions: number };
}

export function evaluateMarket({ market, checks, incidents, singleRegionFallback }: EvaluateInput): Evidence {
  const start = Date.parse(market.window_start);
  const end = Date.parse(market.window_end);
  const rule = market.rule;
  const reasons: string[] = [];

  // Keep only checks inside [start, end], in a stable order.
  const inWindow = checks
    .filter((c) => {
      const t = Date.parse(c.checked_at);
      return t >= start && t <= end;
    })
    .map((c) => ({ region: c.region, ok: c.ok, status_code: c.status_code, error: c.error, checked_at: c.checked_at }))
    .sort((a, b) => a.checked_at.localeCompare(b.checked_at) || a.region.localeCompare(b.region));

  let probes: Evidence["probes"] = null;
  if (rule.probes) {
    const { consecutiveFailures } = rule.probes;
    const minRegions = effectiveMinRegions(rule.probes.minRegions, singleRegionFallback?.activeRegions ?? 0, !!singleRegionFallback);
    const fallback =
      minRegions < rule.probes.minRegions ? { ruleMinRegions: rule.probes.minRegions, activeRegions: singleRegionFallback!.activeRegions } : undefined;
    const expected = Math.max(1, Math.floor((end - start) / EXPECTED_INTERVAL_MS));
    const regions = [...new Set(inWindow.map((c) => c.region))].sort().map((region): RegionResult => {
      const own = inWindow.filter((c) => c.region === region);
      let run = 0;
      let longest = 0;
      let trippedAt: string | null = null;
      for (const c of own) {
        run = c.ok ? 0 : run + 1;
        longest = Math.max(longest, run);
        if (!trippedAt && run >= consecutiveFailures) trippedAt = c.checked_at;
      }
      return {
        region,
        checks: own.length,
        failed: own.filter((c) => !c.ok).length,
        coverage: Math.min(1, round4(own.length / expected)),
        longestFailureRun: longest,
        trippedAt,
      };
    });
    const tripped = regions.filter((r) => r.trippedAt);
    probes = { required: { consecutiveFailures, minRegions }, regions, trippedRegions: tripped.length, fallback };
    if (tripped.length >= minRegions) {
      reasons.push(
        `${tripped.length} probe location${tripped.length === 1 ? "" : "s"} (${tripped.map((r) => r.region).join(", ")}) ` +
          `recorded ${consecutiveFailures} consecutive failed checks`,
      );
    }
  }

  const overlapping = incidents
    .filter((i) => {
      const s = i.started_at ? Date.parse(i.started_at) : NaN;
      const e = i.resolved_at ? Date.parse(i.resolved_at) : Infinity;
      return Number.isFinite(s) && s <= end && e >= start;
    })
    .map((i) => ({ id: i.id, name: i.name, impact: i.impact, status: i.status, started_at: i.started_at, resolved_at: i.resolved_at, url: i.url }))
    .sort((a, b) => (a.started_at ?? "").localeCompare(b.started_at ?? "") || a.id.localeCompare(b.id));

  let statusPage: Evidence["statusPage"] = null;
  if (rule.statusPage) {
    const min = rule.statusPage.minImpact;
    const qualifying = overlapping.filter((i) => IMPACT_RANK[i.impact ?? "none"] >= IMPACT_RANK[min]);
    statusPage = { minImpact: min, qualifying };
    for (const i of qualifying) reasons.push(`Status page incident "${i.name ?? i.id}" with ${i.impact} impact`);
  }

  return {
    version: EVIDENCE_VERSION,
    market: {
      id: market.id,
      pda: market.market_pda,
      question: market.question,
      windowStart: new Date(start).toISOString(),
      windowEnd: new Date(end).toISOString(),
      rule,
    },
    outcome: reasons.length > 0 ? "YES" : "NO",
    reasons,
    probes,
    statusPage,
    checks: inWindow,
    incidents: rule.statusPage ? overlapping : [],
  };
}

/** JSON with object keys sorted at every level, so the hash never depends on key order. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
}

/** sha256 (hex) of the canonical evidence JSON: the value written in the on-chain memo. */
export function evidenceHash(evidence: Evidence): string {
  return createHash("sha256").update(canonicalJson(evidence)).digest("hex");
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}
