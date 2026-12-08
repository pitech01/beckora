/**
 * Probe locations. In production the probes run from one place (the Vercel cron
 * tick), so a rule that needs 2 locations could never trip from probes. Until a
 * second location reports, production applies minRegions: 1. Pure, so it's unit-tested.
 */

/** A location counts as active if it wrote a check within this window. */
export const ACTIVE_REGION_WINDOW_MS = 10 * 60_000;

/** Whether the single-location fallback applies here (Vercel production only). */
export function singleRegionFallbackEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.VERCEL_ENV === "production";
}

/** The minRegions actually applied, given the rule's value and the active location count. */
export function effectiveMinRegions(ruleMinRegions: number, activeRegions: number, fallbackEnabled: boolean): number {
  return fallbackEnabled && activeRegions < 2 ? Math.min(ruleMinRegions, 1) : ruleMinRegions;
}

/** Distinct regions among recent check rows, sorted. */
export function distinctRegions(rows: { region: string }[]): string[] {
  return [...new Set(rows.map((r) => r.region))].sort();
}
