/**
 * Server-only. The resolution pipeline shared by the worker (automatic) and the
 * admin override (manual), PRD §10.4:
 * evidence + hash (frozen) → pm-AMM resolve → memo tx → final DB state.
 * Each step is saved before the next runs, so a retry after a crash resumes
 * where it stopped and never resolves or memos twice.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { must } from "@/lib/db/client";
import { activeProbeRegions } from "@/lib/db/queries";
import { singleRegionFallbackEnabled } from "@/lib/monitoring/regions";
import type { Market } from "@/lib/db/types";
import { evidenceMemo, writeMemo } from "@/lib/solana/memo";
import { onChainWinner, resolveOnChain } from "@/lib/solana/resolver";
import { evaluateMarket, evidenceHash, type Evidence, type EvidenceCheck, type EvidenceIncident } from "./evaluate";

const PAGE = 1000;

/** Applies the market's rule to every check and incident in its window. */
export async function buildEvidence(db: SupabaseClient, m: Market): Promise<Evidence> {
  const checks: EvidenceCheck[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = must(
      await db
        .from("checks")
        .select("region, ok, status_code, error, checked_at")
        .eq("service_id", m.service_id)
        .gte("checked_at", m.window_start)
        .lte("checked_at", m.window_end)
        .order("checked_at")
        .order("id")
        .range(from, from + PAGE - 1),
      "load window checks",
    ) as EvidenceCheck[];
    checks.push(...page);
    if (page.length < PAGE) break;
  }

  const incidents = m.rule.statusPage
    ? (must(
        await db
          .from("incidents")
          .select("id, name, impact, status, started_at, resolved_at, url")
          .eq("service_id", m.service_id)
          .lte("started_at", m.window_end)
          .or(`resolved_at.is.null,resolved_at.gte.${m.window_start}`),
        "load window incidents",
      ) as EvidenceIncident[])
    : [];

  // Production probes from one location: apply minRegions 1 unless a second location is active.
  const singleRegionFallback =
    m.rule.probes && singleRegionFallbackEnabled() ? { activeRegions: (await activeProbeRegions(db)).length } : undefined;

  return evaluateMarket({ market: m, checks, incidents, singleRegionFallback });
}

/** Stores evidence as the frozen basis of the resolution (replacing any not yet anchored on-chain). */
export async function freezeEvidence(db: SupabaseClient, id: string, evidence: Evidence): Promise<Market> {
  return update(db, id, {
    status: "resolving",
    evidence,
    evidence_hash: evidenceHash(evidence),
    resolved_outcome: evidence.outcome,
  });
}

/** Runs (or resumes) the pipeline for one market whose window has closed. */
export async function resolveOne(db: SupabaseClient, market: Market): Promise<Market> {
  let m = market;
  if (!m.market_pda) throw new Error("Market has no on-chain account");

  // 1. Evaluate once and freeze: retries reuse the stored evidence so the hash never drifts.
  if (!m.evidence_hash || !m.resolved_outcome) m = await freezeEvidence(db, m.id, await buildEvidence(db, m));
  const outcome = m.resolved_outcome!;
  const side = outcome === "YES" ? "yes" : "no";

  // 2. Resolve on pm-AMM (skip if a previous attempt already landed).
  if (!m.resolve_tx) {
    const existing = await onChainWinner(m.market_pda!);
    if (existing && existing !== side) {
      throw new Error(`On-chain market already resolved ${existing.toUpperCase()}, evidence says ${outcome}`);
    }
    const sig = existing ? "already-resolved" : await resolveOnChain(m.market_pda!, side);
    m = await update(db, m.id, { resolve_tx: sig });
  }

  // 3. Anchor the evidence hash on-chain.
  if (!m.memo_tx) {
    const sig = await writeMemo(evidenceMemo(m.market_pda!, outcome, m.evidence_hash!));
    m = await update(db, m.id, { memo_tx: sig });
  }

  // 4. Final state.
  return update(db, m.id, {
    status: outcome === "YES" ? "resolved_yes" : "resolved_no",
    resolved_at: new Date().toISOString(),
    last_error: null,
  });
}

async function update(db: SupabaseClient, id: string, patch: Partial<Market>): Promise<Market> {
  return must(await db.from("markets").update(patch).eq("id", id).select("*").single(), "update market") as Market;
}
