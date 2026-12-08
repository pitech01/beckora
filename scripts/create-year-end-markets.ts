/**
 * Creates one "major outage before Jan 1, 2027" market per main provider, priced
 * from incident history (lib/opening.ts). Skips services that already have one.
 * Usage: npm run market:year-end -- [--dry-run]
 */
import { must, serviceDb } from "@/lib/db/client";
import type { Service } from "@/lib/db/types";
import { openingOdds, type OpeningBasis } from "@/lib/opening";
import { DEFAULT_RULE } from "@/lib/resolution/rules";
import { explorerAddressUrl } from "@/lib/solana/constants";
import { getConnection } from "@/lib/solana/connection";
import { getBalances } from "@/lib/solana/faucet";
import { createOutageMarket, resolverKeypair } from "@/lib/solana/resolver";

/** Stripe and Slack were dropped (no Statuspage JSON); Atlassian and Discord take their places. */
const SLUGS = ["cloudflare", "github", "vercel", "openai", "atlassian", "discord"];
const END = new Date("2027-01-01T00:00:00Z");
const LIQUIDITY = 100;
/** Rent + fees per market creation, with headroom (observed ~0.03-0.05 SOL). */
const SOL_PER_MARKET = 0.06;

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const db = serviceDb();
  const services = must(await db.from("services").select("*").in("slug", SLUGS), "load services") as Service[];
  const missing = SLUGS.filter((s) => !services.some((x) => x.slug === s));
  if (missing.length) throw new Error(`Services not seeded: ${missing.join(", ")}`);

  // Skip services that already have a market ending on Jan 1 (on-chain end can be a second early).
  const existing = must(
    await db.from("markets").select("id, service_id, window_start, window_end").gte("window_end", new Date(END.getTime() - 60_000).toISOString()),
    "load existing markets",
  ) as { id: string; service_id: number; window_start: string; window_end: string }[];

  const now = new Date();
  const plan = [];
  for (const slug of SLUGS) {
    const service = services.find((s) => s.slug === slug)!;
    const already = existing.find((m) => m.service_id === service.id);
    if (already) {
      console.log(`skip ${slug}: already has a year-end market`);
      if (!dryRun) await backfillOpening(already, service);
      continue;
    }
    if (!service.statuspage_url) throw new Error(`${slug} has no status page; DEFAULT_RULE needs one`);
    const incidents = must(
      await db.from("incidents").select("impact, started_at").eq("service_id", service.id),
      `load ${slug} incidents`,
    ) as { impact: string | null; started_at: string | null }[];
    const basis = openingOdds({ incidents, now, windowMs: END.getTime() - now.getTime(), minImpact: DEFAULT_RULE.statusPage!.minImpact });
    plan.push({ service, basis, seedBps: Math.round(basis.yes * 100) * 100 });
  }

  console.table(
    plan.map(({ service, basis, seedBps }) => ({
      service: service.slug,
      open: `${seedBps / 100}%`,
      method: basis.method,
      incidents: basis.incidents,
      since: basis.since?.slice(0, 10) ?? "-",
      windows: `${basis.hits}/${basis.windows}`,
    })),
  );
  if (plan.length === 0) return;

  const kp = resolverKeypair();
  const bal = await getBalances(getConnection(), kp.publicKey);
  const needUsdc = plan.length * LIQUIDITY;
  const needSol = plan.length * SOL_PER_MARKET;
  console.log(`resolver ${kp.publicKey.toBase58()}: ${bal.usdc} mUSDC, ${bal.sol} SOL; needs ${needUsdc} mUSDC, ~${needSol} SOL`);
  if (bal.usdc < needUsdc || bal.sol < needSol) {
    throw new Error(
      `Shortfall: ${Math.max(0, needUsdc - bal.usdc)} mUSDC, ${Math.max(0, needSol - bal.sol).toFixed(3)} SOL. Nothing was created.`,
    );
  }
  if (dryRun) {
    console.log("dry run: nothing created");
    return;
  }

  for (const { service, basis, seedBps } of plan) {
    const market = await createOutageMarket({
      service,
      question: `Will ${service.name} have a major outage before Jan 1, 2027?`,
      windowStart: now,
      windowEnd: END,
      rule: DEFAULT_RULE,
      seedBps,
      liquidityUsdc: LIQUIDITY,
    });
    await storeOpening(market.id, basis, service.slug);
    console.log(`created ${service.slug}: ${seedBps / 100}% id=${market.id} pda=${market.market_pda} ${explorerAddressUrl(market.market_pda!)}`);
  }
}

async function storeOpening(marketId: string, basis: OpeningBasis, slug: string): Promise<void> {
  must(
    await serviceDb().from("app_state").upsert({ key: `market_opening:${marketId}`, value: basis }).select("key"),
    `store opening basis for ${slug}`,
  );
}

/** A market created before its basis was saved: recompute it as of the market's own start. */
async function backfillOpening(m: { id: string; window_start: string; window_end: string }, service: Service): Promise<void> {
  const db = serviceDb();
  const have = await db.from("app_state").select("key").eq("key", `market_opening:${m.id}`).maybeSingle();
  if (have.data) return;
  const start = new Date(m.window_start);
  const incidents = must(
    await db.from("incidents").select("impact, started_at").eq("service_id", service.id).lte("started_at", m.window_start),
    `load ${service.slug} incidents`,
  ) as { impact: string | null; started_at: string | null }[];
  const basis = openingOdds({ incidents, now: start, windowMs: Date.parse(m.window_end) - start.getTime(), minImpact: DEFAULT_RULE.statusPage!.minImpact });
  await storeOpening(m.id, basis, service.slug);
  console.log(`backfilled opening basis for ${service.slug}: ${Math.round(basis.yes * 100)}% (${basis.method})`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
