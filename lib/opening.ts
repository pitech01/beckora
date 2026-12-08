/**
 * Opening YES price for a long-window outage market, from incident history:
 * the share of past windows of the same length that contained at least one
 * incident of the market's minimum impact or worse.
 */
import { impactRank } from "@/lib/monitoring/statuspage";

export const FALLBACK_YES = 0.25;
export const MIN_YES = 0.05;
export const MAX_YES = 0.9;
export const MIN_INCIDENTS = 5;
/** Window start positions are this far apart. */
export const STEP_MS = 6 * 3_600_000;

export interface OpeningInput {
  incidents: { impact: string | null; started_at: string | null }[];
  now: Date;
  windowMs: number;
  /** Lowest impact that would resolve the market YES, e.g. "major". */
  minImpact: "minor" | "major" | "critical";
}

export interface OpeningBasis {
  /** Opening YES probability, 0..1, already clamped. */
  yes: number;
  method: "history" | "too-few-incidents" | "history-too-short";
  /** Incidents in the history (any impact). */
  incidents: number;
  /** Oldest incident start, ISO. */
  since: string | null;
  /** Past windows examined and how many contained a qualifying incident. */
  windows: number;
  hits: number;
  minImpact: string;
  windowDays: number;
  computedAt: string;
}

export function openingOdds({ incidents, now, windowMs, minImpact }: OpeningInput): OpeningBasis {
  const starts = incidents
    .map((i) => ({ t: i.started_at ? Date.parse(i.started_at) : NaN, rank: impactRank(i.impact) }))
    .filter((i) => Number.isFinite(i.t) && i.t <= now.getTime())
    .sort((a, b) => a.t - b.t);
  const since = starts.length ? new Date(starts[0].t).toISOString() : null;
  const base = {
    incidents: starts.length,
    since,
    minImpact,
    windowDays: Math.round((windowMs / 86_400_000) * 10) / 10,
    computedAt: now.toISOString(),
  };

  if (starts.length < MIN_INCIDENTS) return { ...base, yes: FALLBACK_YES, method: "too-few-incidents", windows: 0, hits: 0 };

  const qualifying = starts.filter((s) => s.rank >= impactRank(minImpact)).map((s) => s.t);
  const lastStart = now.getTime() - windowMs;
  let windows = 0;
  let hits = 0;
  for (let t = starts[0].t; t <= lastStart; t += STEP_MS) {
    windows++;
    if (qualifying.some((q) => q >= t && q < t + windowMs)) hits++;
  }
  if (windows === 0) return { ...base, yes: FALLBACK_YES, method: "history-too-short", windows: 0, hits: 0 };

  const raw = hits / windows;
  return { ...base, yes: Math.min(MAX_YES, Math.max(MIN_YES, raw)), method: "history", windows, hits };
}

/** Plain-language line for the market page. */
export function openingLabel(b: OpeningBasis, formatDate: (iso: string) => string): string {
  const since = b.since ? ` since ${formatDate(b.since)}` : "";
  const pct = `${Math.round(b.yes * 100)}%`;
  if (b.method === "history") {
    return `Opening odds of ${pct} based on ${b.incidents} incidents${since}: ${b.hits} of ${b.windows} past ${b.windowDays}-day windows had a ${b.minImpact} or worse incident.`;
  }
  if (b.method === "history-too-short") {
    return `Opened at the default ${pct}: our ${b.incidents} incidents${since} cover less than one ${b.windowDays}-day window, too little history to price from.`;
  }
  return `Opened at the default ${pct}: only ${b.incidents} incidents on record${since}, too few to price from.`;
}
