import { requireCron } from "@/lib/admin";
import { serverEnv } from "@/lib/env";
import { runTick } from "@/worker/tick";

/** Probes time out at 10 s and resolution stops starting markets at 25 s, so a tick ends well under this. */
export const maxDuration = 60;

/**
 * One worker tick, called every minute by Supabase pg_cron + pg_net with the
 * x-cron-secret header. Returns what the tick did.
 */
export async function POST(req: Request) {
  const denied = requireCron(req);
  if (denied) return denied;
  try {
    const beat = await runTick(serverEnv().WORKER_REGION, "cron");
    return Response.json({
      checksWritten: beat.checksWritten,
      incidentsUpdated: beat.incidentsUpdated,
      marketsResolved: beat.marketsResolved,
      marketsFailed: beat.marketsFailed,
      resolutionSkipped: beat.resolutionSkipped,
      durationMs: beat.durationMs,
      region: beat.region,
      errors: beat.errors,
    });
  } catch (err) {
    console.error("[cron] tick failed", err);
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
