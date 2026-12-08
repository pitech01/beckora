/** Shape of the worker heartbeat stored in app_state after every tick (cron or `npm run worker`). */
export const HEARTBEAT_KEY = "worker_heartbeat";

export interface WorkerHeartbeat {
  /** When the tick finished. */
  at: string;
  region: string;
  /** "cron" for the Vercel route, "worker" for the long-running process. */
  source: "cron" | "worker";
  durationMs: number;
  checksWritten: number;
  /** Null when status pages weren't due this tick (they're polled every 5 minutes). */
  incidentsUpdated: number | null;
  marketsResolved: number;
  marketsFailed: number;
  /** True when another tick held the resolution lock, so this one skipped resolving. */
  resolutionSkipped: boolean;
  errors: string[];
}
