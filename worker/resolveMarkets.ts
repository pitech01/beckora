import { must, serviceDb } from "@/lib/db/client";
import type { Market } from "@/lib/db/types";
import { resolveOne } from "@/lib/resolution/resolve";

/** Wait this long after window end so the last in-window probe has landed. */
const GRACE_MS = 90_000;
/** After this many failed attempts the market is marked `failed` for an admin. */
export const MAX_ATTEMPTS = 5;

/** Resolves every market whose window has closed (PRD §10.4). */
export async function resolveMarkets(): Promise<void> {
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

  for (const m of due) {
    try {
      const done = await resolveOne(db, m);
      console.log(`[resolver] ${m.id} resolved ${done.resolved_outcome} memo=${done.memo_tx}`);
    } catch (err) {
      const msg = (err instanceof Error ? err.message : String(err)).slice(0, 500);
      const attempts = m.resolve_attempts + 1;
      await db
        .from("markets")
        .update({ resolve_attempts: attempts, last_error: msg, status: attempts >= MAX_ATTEMPTS ? "failed" : "resolving" })
        .eq("id", m.id);
      console.error(`[resolver] ${m.id} attempt ${attempts}/${MAX_ATTEMPTS} failed: ${msg}`);
    }
  }
}
