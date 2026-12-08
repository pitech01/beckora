/** Pure helpers that turn bucketed checks into what the UI shows. */

export interface BucketRow {
  service_id: number;
  region: string;
  bucket: number;
  total: number;
  failed: number;
  avg_latency: number | null;
}

export type CellState = "up" | "degraded" | "down" | "empty";

export interface Cell {
  state: CellState;
  total: number;
  failed: number;
  latency: number | null;
  /** Bucket start, ISO. */
  from: string;
}

/** A bucket is down when most checks failed, degraded when any failed. */
export function cellState(total: number, failed: number): CellState {
  if (total === 0) return "empty";
  if (failed === 0) return "up";
  return failed * 2 >= total ? "down" : "degraded";
}

/** Fills `buckets` cells (oldest first) for one service/region from sparse rows. */
export function toCells(rows: BucketRow[], buckets: number, hours: number, now = Date.now()): Cell[] {
  const size = (hours * 3_600_000) / buckets;
  const start = now - hours * 3_600_000;
  const byBucket = new Map(rows.map((r) => [r.bucket, r]));
  return Array.from({ length: buckets }, (_, i) => {
    const r = byBucket.get(i);
    return {
      state: cellState(r?.total ?? 0, r?.failed ?? 0),
      total: r?.total ?? 0,
      failed: r?.failed ?? 0,
      latency: r?.avg_latency ?? null,
      from: new Date(start + i * size).toISOString(),
    };
  });
}

/**
 * Groups raw checks into `buckets` equal buckets over [fromMs, toMs], one set of
 * rows per region: the same shape the `service_buckets` SQL function returns,
 * but for a fixed window instead of "the last N hours from now".
 */
export function bucketChecks(
  checks: { region: string; ok: boolean; latency_ms: number | null; checked_at: string }[],
  fromMs: number,
  toMs: number,
  buckets: number,
  serviceId = 0,
): BucketRow[] {
  const size = (toMs - fromMs) / buckets;
  const acc = new Map<string, { region: string; bucket: number; total: number; failed: number; latSum: number; latN: number }>();
  for (const c of checks) {
    const t = Date.parse(c.checked_at);
    if (t < fromMs || t > toMs) continue;
    const bucket = Math.min(buckets - 1, Math.floor((t - fromMs) / size));
    const key = `${c.region}|${bucket}`;
    const row = acc.get(key) ?? { region: c.region, bucket, total: 0, failed: 0, latSum: 0, latN: 0 };
    row.total += 1;
    if (!c.ok) row.failed += 1;
    else if (c.latency_ms !== null) {
      row.latSum += c.latency_ms;
      row.latN += 1;
    }
    acc.set(key, row);
  }
  return [...acc.values()].map((r) => ({
    service_id: serviceId,
    region: r.region,
    bucket: r.bucket,
    total: r.total,
    failed: r.failed,
    avg_latency: r.latN ? Math.round(r.latSum / r.latN) : null,
  }));
}

/** Share of successful checks, or null with no data. */
export function uptimePct(rows: Pick<BucketRow, "total" | "failed">[]): number | null {
  const total = rows.reduce((s, r) => s + r.total, 0);
  if (total === 0) return null;
  const failed = rows.reduce((s, r) => s + r.failed, 0);
  return (total - failed) / total;
}

export type LiveStatus = "up" | "down" | "stale" | "unknown";

/** Current status from the latest check per region. Stale if no region reported in `staleMs`. */
export function liveStatus(
  latest: { ok: boolean; checked_at: string }[],
  staleMs = 5 * 60_000,
  now = Date.now(),
): LiveStatus {
  const fresh = latest.filter((c) => now - new Date(c.checked_at).getTime() <= staleMs);
  if (latest.length === 0) return "unknown";
  if (fresh.length === 0) return "stale";
  return fresh.some((c) => !c.ok) ? "down" : "up";
}
