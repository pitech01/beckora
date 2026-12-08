import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { serviceDb } from "@/lib/db/client";
import { withLock } from "@/lib/db/lock";
import type { Market } from "@/lib/db/types";
import { applyOverride } from "@/lib/resolution/evaluate";
import { buildEvidence, freezeEvidence, resolveOne } from "@/lib/resolution/resolve";
import { onChainWinner } from "@/lib/solana/resolver";
import { RESOLVER_LOCK, RESOLVER_LOCK_STALE_MS } from "@/worker/resolveMarkets";

const bodySchema = z.object({
  outcome: z.enum(["YES", "NO"]),
  reason: z.string().trim().min(10).max(500),
});

/**
 * Admin: manual resolve override (PRD §4, §12.6). Records the rule's own result
 * and the admin's reason in the hashed evidence, then runs the normal pipeline.
 * Only for markets whose window has ended and that aren't resolved on-chain yet.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/markets/[id]/resolve">) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Body must be { outcome: YES | NO, reason: 10–500 characters }" }, { status: 400 });
  }
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "Market not found" }, { status: 404 });

  const db = serviceDb();
  const res = await db.from("markets").select("*").eq("id", id).maybeSingle();
  if (res.error) return Response.json({ error: res.error.message }, { status: 500 });
  const market = res.data as Market | null;
  if (!market) return Response.json({ error: "Market not found" }, { status: 404 });

  if (market.status === "resolved_yes" || market.status === "resolved_no") {
    return Response.json({ error: "This market is already resolved." }, { status: 409 });
  }
  if (Date.parse(market.window_end) > Date.now()) {
    return Response.json({ error: "The window hasn't ended yet. pm-AMM only allows resolving after it ends." }, { status: 409 });
  }
  if (!market.market_pda) return Response.json({ error: "Market has no on-chain account" }, { status: 409 });
  if (market.resolve_tx || (await onChainWinner(market.market_pda))) {
    return Response.json(
      { error: "The market is already resolved on-chain, so its outcome can't be changed. Let the worker finish it." },
      { status: 409 },
    );
  }

  try {
    // Same lock as the worker's resolution pass, so a tick can't resolve this market at the same moment.
    const run = await withLock(db, RESOLVER_LOCK, "admin-override", RESOLVER_LOCK_STALE_MS, async () => {
      // Re-read under the lock: a tick may have resolved it since the checks above.
      const fresh = (await db.from("markets").select("*").eq("id", id).single()).data as Market | null;
      if (!fresh || fresh.resolve_tx || fresh.status === "resolved_yes" || fresh.status === "resolved_no") return null;
      const evidence = applyOverride(await buildEvidence(db, fresh), parsed.data.outcome, parsed.data.reason, new Date().toISOString());
      const frozen = await freezeEvidence(db, fresh.id, evidence);
      return resolveOne(db, frozen);
    });
    if (!run.acquired) {
      return Response.json({ error: "The worker is resolving markets right now. Try again in a minute." }, { status: 409 });
    }
    if (!run.value) {
      return Response.json({ error: "The worker resolved this market a moment ago. Reload to see the outcome." }, { status: 409 });
    }
    return Response.json({ market: run.value });
  } catch (err) {
    // Evidence stays frozen with the override; the worker retries the remaining steps.
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
