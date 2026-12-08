import { connection } from "next/server";
import { Suspense } from "react";
import { PortfolioView } from "@/components/portfolio/PortfolioView";
import { listMarkets } from "@/lib/db/queries";
import { marketPhase } from "@/lib/markets";

export default function PortfolioPage() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-10 pb-20">
      <h1 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">Portfolio</h1>
      <p className="mt-2 max-w-xl text-muted-foreground">
        Your YES and NO tokens in every market. Winning tokens redeem for 1 mUSDC each once a market resolves.
      </p>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading markets…</p>}>
        <Positions />
      </Suspense>
    </div>
  );
}

async function Positions() {
  await connection();
  const markets = (await listMarkets())
    .filter((m) => m.market_pda)
    .map((m) => ({
      id: m.id,
      pda: m.market_pda!,
      question: m.question,
      service: m.service.name,
      phase: marketPhase(m),
      outcome: m.resolved_outcome,
      windowEnd: m.window_end,
    }));
  return <PortfolioView markets={markets} />;
}
