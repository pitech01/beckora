import { must, serviceDb } from "@/lib/db/client";
import { withLock } from "@/lib/db/lock";
import type { Market } from "@/lib/db/types";
import { resolveOne } from "@/lib/resolution/resolve";

/** Wait this long after window end so the last in-window probe has landed. */
const GRACE_MS = 90_000;
/** After this many failed attempts the market is marked `failed` for an admin. */
export const MAX_ATTEMPTS = 5;

/**
 * One resolver at a time across every tick, worker and admin override. A cron tick
 * is killed at 60 s, so a lock older than this means its holder died.
 */
export const RESOLVER_LOCK = "resolver";
export const RESOLVER_LOCK_STALE_MS = 3 * 60_000;

export interface ResolveSummary {
  resolved: number;
  failed: number;
  /** Due markets left for the next tick because the time budget ran out. */
  deferred: number;
  /** True if another tick held the lock, so nothing was attempted. */
  skipped: boolean;
}

/**
 * Resolves every market whose window has closed (PRD §10.4), holding the resolver lock.
 * `startBefore` (epoch ms): don't start another market after this time, so a cron tick stays under its limit.
 */
export async function resolveMarkets(opts: { holder?: string; startBefore?: number } = {}): Promise<ResolveSummary> {
  const db = serviceDb();
  const run = await withLock(db, RESOLVER_LOCK, opts.holder ?? "worker", RESOLVER_LOCK_STALE_MS, () => resolveDue(opts.startBefore));
  if (!run.acquired) {
    console.log("[resolver] another tick holds the resolver lock, skipping");
    return { resolved: 0, failed: 0, deferred: 0, skipped: true };
  }
  return run.value;
}

async function resolveDue(startBefore = Infinity): Promise<ResolveSummary> {
  const db = serviceDb();
  const cutoff = new Date(Date.now() - GRACE_MS).toISOString();
  const due = must(
    await db
      .from("markets")
      .select("*")
      .in("status", ["open", "resolving"])
      .lte("window_end", cutoff)
      .lt("resolve_attempts", MAX_ATTEMPTS)
      .order("window_end"),
    "load due markets",
  ) as Market[];

  const summary: ResolveSummary = { resolved: 0, failed: 0, deferred: 0, skipped: false };
  for (const [i, m] of due.entries()) {
    if (Date.now() >= startBefore) {
      summary.deferred = due.length - i;
      console.log(`[resolver] time budget used, ${summary.deferred} market(s) left for the next tick`);
      break;
    }
    try {
      const done = await resolveOne(db, m);
      summary.resolved++;
      console.log(`[resolver] ${m.id} resolved ${done.resolved_outcome} memo=${done.memo_tx}`);
    } catch (err) {
      summary.failed++;
      const msg = (err instanceof Error ? err.message : String(err)).slice(0, 500);
      const attempts = m.resolve_attempts + 1;
      await db
        .from("markets")
        .update({ resolve_attempts: attempts, last_error: msg, status: attempts >= MAX_ATTEMPTS ? "failed" : "resolving" })
        .eq("id", m.id);
      console.error(`[resolver] ${m.id} attempt ${attempts}/${MAX_ATTEMPTS} failed: ${msg}`);
    }
  }
  return summary;
}
