import type { Market, MarketStatus } from "@/lib/db/types";

export type MarketPhase = "open" | "resolving" | "resolved_yes" | "resolved_no" | "failed";

/** Phase as users see it: an open market past its window is already "resolving". */
export function marketPhase(m: Pick<Market, "status" | "window_end">, now = Date.now()): MarketPhase {
  if (m.status === "open" && new Date(m.window_end).getTime() <= now) return "resolving";
  return m.status as MarketStatus;
}

export const PHASE_LABEL: Record<MarketPhase, string> = {
  open: "Trading open",
  resolving: "Resolving",
  resolved_yes: "Resolved YES",
  resolved_no: "Resolved NO",
  failed: "Needs review",
};

/** "Dec 8, 00:00 UTC" */
export function formatUtc(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  return `${date}, ${d.toISOString().slice(11, 16)} UTC`;
}

/**
 * How to chart a market's window: always the window itself (start to end),
 * one cell per minute up to 90 minutes, otherwise 90 cells.
 */
export function windowFrame(m: Pick<Market, "window_start" | "window_end">, now = Date.now()) {
  const start = new Date(m.window_start).getTime();
  const end = new Date(m.window_end).getTime();
  const minutes = Math.max(1, Math.round((end - start) / 60_000));
  return { started: now > start, hours: (end - start) / 3_600_000, buckets: Math.min(90, minutes) };
}
