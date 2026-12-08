/**
 * Creates a short Beckora Demo API market with the resolver wallet.
 * Usage: npm run market:demo -- [minutes=30]
 */
import { must, serviceDb } from "@/lib/db/client";
import type { Service } from "@/lib/db/types";
import { explorerAddressUrl, explorerTxUrl } from "@/lib/solana/constants";
import { createOutageMarket } from "@/lib/solana/resolver";
import { DEMO_RULE } from "@/lib/resolution/rules";

async function main() {
  const minutes = Number(process.argv[2] ?? 30);
  if (!Number.isFinite(minutes) || minutes < 6) throw new Error("Window must be at least 6 minutes");

  const service = must(
    await serviceDb().from("services").select("*").eq("slug", "beckora-demo").single(),
    "load demo service (run npm run db:seed first)",
  ) as Service;

  const start = new Date();
  const end = new Date(start.getTime() + minutes * 60_000);
  console.log(`Creating ${minutes}-minute demo market…`);

  const market = await createOutageMarket({
    service,
    question: `Will the Beckora Demo API go down in the next ${minutes} minutes?`,
    windowStart: start,
    windowEnd: end,
    rule: DEMO_RULE,
    seedBps: 5000,
    liquidityUsdc: 50,
  });

  console.log("\nMarket created");
  console.log("  DB id:      ", market.id);
  console.log("  Market PDA: ", market.market_pda);
  console.log("  Window end: ", market.window_end);
  console.log("  Account:    ", explorerAddressUrl(market.market_pda!));
  console.log("  Create tx:  ", explorerTxUrl(market.created_tx!));
  console.log("  Reference app: https://pm-amm-devnet.vercel.app");
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
