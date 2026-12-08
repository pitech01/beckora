import { z } from "zod";
import type { Impact } from "@/lib/db/types";

export const IMPACT_ORDER: Record<Impact, number> = { none: 0, minor: 1, major: 2, critical: 3 };

export function impactRank(impact: string | null | undefined): number {
  return impact && impact in IMPACT_ORDER ? IMPACT_ORDER[impact as Impact] : 0;
}

const incidentSchema = z.object({
  id: z.string(),
  name: z.string().nullable().optional(),
  status: z.string().nullable().optional(),
  impact: z.string().nullable().optional(),
  created_at: z.string().nullable().optional(),
  started_at: z.string().nullable().optional(),
  resolved_at: z.string().nullable().optional(),
  shortlink: z.string().nullable().optional(),
  components: z.array(z.object({ name: z.string() }).passthrough()).optional(),
});

const incidentsResponseSchema = z.object({ incidents: z.array(incidentSchema.passthrough()) });

export interface FetchedIncident {
  id: string;
  name: string | null;
  impact: Impact | null;
  status: string | null;
  started_at: string | null;
  resolved_at: string | null;
  url: string | null;
  components: string[];
  raw: unknown;
}

/** Latest incidents (up to `limit`) from an Atlassian Statuspage, optionally filtered by component name. */
export async function fetchIncidents(baseUrl: string, component?: string | null, limit = 50): Promise<FetchedIncident[]> {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/api/v2/incidents.json`, {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000), // keeps a cron tick well under its 60 s limit
    headers: { "User-Agent": "BeckoraMonitor/1.0", Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Statuspage ${baseUrl} returned HTTP ${res.status}`);
  const parsed = incidentsResponseSchema.parse(await res.json());
  return parsed.incidents
    .slice(0, limit)
    .map((i) => ({
      id: i.id,
      name: i.name ?? null,
      impact: i.impact && i.impact in IMPACT_ORDER ? (i.impact as Impact) : null,
      status: i.status ?? null,
      started_at: i.started_at ?? i.created_at ?? null,
      resolved_at: i.resolved_at ?? null,
      url: i.shortlink ?? null,
      components: (i.components ?? []).map((c) => c.name),
      raw: i,
    }))
    .filter((i) => !component || i.components.some((c) => c.toLowerCase().includes(component.toLowerCase())));
}
