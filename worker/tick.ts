/**
 * One worker tick: probes, status-page polling (every 5 min) and market resolution,
 * then the heartbeat. Shared by the Vercel cron route and the long-running `npm run worker`.
 */
import { serviceDb } from "@/lib/db/client";
import { HEARTBEAT_KEY, type WorkerHeartbeat } from "@/lib/db/heartbeat";
import { pollStatusPages } from "./pollStatusPages";
import { resolveMarkets } from "./resolveMarkets";
import { runProbes } from "./runProbes";

const STATUSPAGE_INTERVAL_MS = 5 * 60_000;
const STATUSPAGE_KEY = "statuspages_polled_at";
/** Resolution doesn't start another market after this much of the tick has passed (cron limit is 60 s). */
const RESOLVE_START_BUDGET_MS = 25_000;

/** True if status pages are due; claims this slot first so parallel ticks don't both poll. */
async function claimStatusPagePoll(): Promise<boolean> {
  const db = serviceDb();
  const { data, error } = await db.from("app_state").select("value").eq("key", STATUSPAGE_KEY).maybeSingle();
  if (error) throw new Error(`read ${STATUSPAGE_KEY}: ${error.message}`);
  const last = typeof data?.value === "string" ? Date.parse(data.value) : 0;
  if (Date.now() - last < STATUSPAGE_INTERVAL_MS - 5_000) return false; // 5 s slack for cron jitter
  const up = await db.from("app_state").upsert({ key: STATUSPAGE_KEY, value: new Date().toISOString() });
  if (up.error) throw new Error(`write ${STATUSPAGE_KEY}: ${up.error.message}`);
  return true;
}

export async function runTick(region: string, source: WorkerHeartbeat["source"]): Promise<WorkerHeartbeat> {
  const started = Date.now();
  const errors: string[] = [];
  const fail = (what: string) => (err: unknown) => {
    const msg = `${what}: ${err instanceof Error ? err.message : String(err)}`.slice(0, 300);
    errors.push(msg);
    console.error(`[tick] ${msg}`);
    return null;
  };

  const [checksWritten, incidentsUpdated, resolution] = await Promise.all([
    runProbes(region).catch(fail("probes")),
    claimStatusPagePoll()
      .then((due) => (due ? pollStatusPages() : null))
      .catch(fail("status pages")),
    resolveMarkets({ holder: `${source}:${region}`, startBefore: started + RESOLVE_START_BUDGET_MS }).catch(fail("resolution")),
  ]);

  const beat: WorkerHeartbeat = {
    at: new Date().toISOString(),
    region,
    source,
    durationMs: Date.now() - started,
    checksWritten: checksWritten ?? 0,
    incidentsUpdated,
    marketsResolved: resolution?.resolved ?? 0,
    marketsFailed: resolution?.failed ?? 0,
    resolutionSkipped: resolution?.skipped ?? false,
    errors,
  };
  const { error } = await serviceDb().from("app_state").upsert({ key: HEARTBEAT_KEY, value: beat });
  if (error) beat.errors.push(`heartbeat: ${error.message}`);
  return beat;
}
