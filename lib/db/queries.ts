import type { SupabaseClient } from "@supabase/supabase-js";
import { bucketChecks, liveStatus, toCells, uptimePct, type BucketRow, type Cell, type LiveStatus } from "@/lib/monitoring/health";
import { ACTIVE_REGION_WINDOW_MS, distinctRegions } from "@/lib/monitoring/regions";
import { anonDb, must } from "./client";
import { HEARTBEAT_KEY, type WorkerHeartbeat } from "./heartbeat";
import type { OpeningBasis } from "@/lib/opening";
import type { Check, Incident, Market, Service } from "./types";

export const BUCKETS = 90;

export async function listServices(db: SupabaseClient = anonDb()): Promise<Service[]> {
  return must(await db.from("services").select("*").order("id"), "list services") as Service[];
}

export async function getService(slug: string, db: SupabaseClient = anonDb()): Promise<Service | null> {
  const res = await db.from("services").select("*").eq("slug", slug).maybeSingle();
  if (res.error) throw new Error(`get service: ${res.error.message}`);
  return res.data as Service | null;
}

export async function getDemoServiceUp(db: SupabaseClient = anonDb()): Promise<boolean> {
  const res = await db.from("app_state").select("value").eq("key", "demo_service_up").maybeSingle();
  if (res.error) throw new Error(`read demo_service_up: ${res.error.message}`);
  return res.data?.value !== false;
}

export async function setDemoServiceUp(db: SupabaseClient, up: boolean): Promise<void> {
  const { error } = await db.from("app_state").upsert({ key: "demo_service_up", value: up });
  if (error) throw new Error(`write demo_service_up: ${error.message}`);
}

async function bucketRows(
  hours: number,
  opts: { serviceId?: number; byRegion?: boolean; buckets?: number } = {},
  db: SupabaseClient = anonDb(),
): Promise<BucketRow[]> {
  const res = await db.rpc("service_buckets", {
    p_hours: hours,
    p_buckets: opts.buckets ?? BUCKETS,
    p_service_id: opts.serviceId ?? null,
    p_by_region: opts.byRegion ?? false,
  });
  return must(res, "service_buckets") as BucketRow[];
}

/** Probe locations that wrote a check in the last 10 minutes, sorted. */
export async function activeProbeRegions(db: SupabaseClient = anonDb()): Promise<string[]> {
  const since = new Date(Date.now() - ACTIVE_REGION_WINDOW_MS).toISOString();
  const rows = must(
    await db.from("checks").select("region").gte("checked_at", since).order("checked_at", { ascending: false }).limit(2000),
    "active probe regions",
  ) as { region: string }[];
  return distinctRegions(rows);
}

/** The last cron/worker tick summary (written by worker/tick.ts), or null if none yet. */
export async function getWorkerHeartbeat(db: SupabaseClient = anonDb()): Promise<WorkerHeartbeat | null> {
  const res = await db.from("app_state").select("value").eq("key", HEARTBEAT_KEY).maybeSingle();
  if (res.error) throw new Error(`read heartbeat: ${res.error.message}`);
  return (res.data?.value as WorkerHeartbeat | undefined) ?? null;
}

export async function latestChecks(db: SupabaseClient = anonDb()): Promise<Check[]> {
  return must(await db.rpc("latest_checks"), "latest_checks") as Check[];
}

export interface ServiceHealth {
  service: Service;
  status: LiveStatus;
  latencyMs: number | null;
  lastCheckedAt: string | null;
  uptime24h: number | null;
  cells: Cell[];
  regions: string[];
}

/** One row per service for the landing grid: live status, latency, 24h uptime, 90 cells. */
export async function healthOverview(): Promise<ServiceHealth[]> {
  const [services, rows, latest] = await Promise.all([listServices(), bucketRows(24), latestChecks()]);
  return services.map((service) => {
    const own = rows.filter((r) => r.service_id === service.id);
    const last = latest.filter((c) => c.service_id === service.id);
    const newest = [...last].sort((a, b) => b.checked_at.localeCompare(a.checked_at))[0];
    return {
      service,
      status: liveStatus(last),
      latencyMs: newest?.ok ? newest.latency_ms : null,
      lastCheckedAt: newest?.checked_at ?? null,
      uptime24h: uptimePct(own),
      cells: toCells(own, BUCKETS, 24),
      regions: last.map((c) => c.region),
    };
  });
}

export interface RegionSeries {
  region: string;
  cells: Cell[];
  uptime: number | null;
}

/** Per-region cells for one service over the last `hours`. */
export async function serviceSeries(serviceId: number, hours: number, buckets = BUCKETS): Promise<RegionSeries[]> {
  const rows = await bucketRows(hours, { serviceId, byRegion: true, buckets });
  const regions = [...new Set(rows.map((r) => r.region))].sort();
  return regions.map((region) => {
    const own = rows.filter((r) => r.region === region);
    return { region, cells: toCells(own, buckets, hours), uptime: uptimePct(own) };
  });
}

/**
 * Per-region cells for one service over a market's own window [from, to]
 * (not "the last N hours"): cells after `now` stay empty while the market is open.
 */
export async function windowSeries(serviceId: number, from: string, to: string, buckets: number): Promise<RegionSeries[]> {
  const fromMs = Date.parse(from);
  const toMs = Date.parse(to);
  const until = new Date(Math.min(toMs, Date.now())).toISOString();
  const checks: Pick<Check, "region" | "ok" | "latency_ms" | "checked_at">[] = [];
  const PAGE = 1000;
  for (let page = 0; page < 30; page++) {
    const res = await anonDb()
      .from("checks")
      .select("region, ok, latency_ms, checked_at")
      .eq("service_id", serviceId)
      .gte("checked_at", from)
      .lte("checked_at", until)
      .order("checked_at")
      .order("id")
      .range(page * PAGE, page * PAGE + PAGE - 1);
    const rows = must(res, "window checks") as typeof checks;
    checks.push(...rows);
    if (rows.length < PAGE) break;
  }
  const rows = bucketChecks(checks, fromMs, toMs, buckets, serviceId);
  const hours = (toMs - fromMs) / 3_600_000;
  const regions = [...new Set(rows.map((r) => r.region))].sort();
  return regions.map((region) => {
    const own = rows.filter((r) => r.region === region);
    return { region, cells: toCells(own, buckets, hours, toMs), uptime: uptimePct(own) };
  });
}

/** Incidents whose [started_at, resolved_at ?? now] overlaps [from, to]. */
export async function incidentsInWindow(serviceId: number, from: string, to: string): Promise<Incident[]> {
  const res = await anonDb()
    .from("incidents")
    .select("id, service_id, name, impact, status, started_at, resolved_at, url, fetched_at")
    .eq("service_id", serviceId)
    .lte("started_at", to)
    .or(`resolved_at.is.null,resolved_at.gte.${from}`)
    .order("started_at", { ascending: false });
  return must(res, "incidents in window") as Incident[];
}

export async function uptimeFor(serviceId: number, hours: number): Promise<number | null> {
  return uptimePct(await bucketRows(hours, { serviceId }));
}

export async function serviceIncidents(serviceId: number, limit = 20): Promise<Incident[]> {
  const res = await anonDb()
    .from("incidents")
    .select("id, service_id, name, impact, status, started_at, resolved_at, url, fetched_at")
    .eq("service_id", serviceId)
    .order("started_at", { ascending: false })
    .limit(limit);
  return must(res, "service incidents") as Incident[];
}

/** Raw checks for one service (bounded; for per-region detail and the checks API). */
export async function recentChecks(serviceId: number, hours: number, limit = 1000): Promise<Check[]> {
  const since = new Date(Date.now() - hours * 3_600_000).toISOString();
  const res = await anonDb()
    .from("checks")
    .select("*")
    .eq("service_id", serviceId)
    .gte("checked_at", since)
    .order("checked_at", { ascending: false })
    .limit(limit);
  return must(res, "recent checks") as Check[];
}

export type MarketWithService = Market & { service: Pick<Service, "slug" | "name" | "is_demo"> };

const MARKET_SELECT = "*, service:services(slug, name, is_demo)";

export async function listMarkets(filter: { serviceId?: number } = {}): Promise<MarketWithService[]> {
  let q = anonDb().from("markets").select(MARKET_SELECT).order("window_end", { ascending: true });
  if (filter.serviceId) q = q.eq("service_id", filter.serviceId);
  return must(await q, "list markets") as MarketWithService[];
}

/** How a market's opening YES price was derived (stored by scripts/create-year-end-markets.ts), or null. */
export async function getMarketOpening(id: string): Promise<OpeningBasis | null> {
  const res = await anonDb().from("app_state").select("value").eq("key", `market_opening:${id}`).maybeSingle();
  if (res.error) throw new Error(`read market opening: ${res.error.message}`);
  return (res.data?.value as OpeningBasis | undefined) ?? null;
}

export async function getMarket(id: string): Promise<MarketWithService | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const res = await anonDb().from("markets").select(MARKET_SELECT).eq("id", id).maybeSingle();
  if (res.error) throw new Error(`get market: ${res.error.message}`);
  return res.data as MarketWithService | null;
}
