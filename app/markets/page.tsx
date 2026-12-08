import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { MarketCard } from "@/components/market/MarketCard";
import { listMarkets } from "@/lib/db/queries";
import { marketPhase, type MarketPhase } from "@/lib/markets";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "open", label: "Open", phases: ["open"] },
  { key: "resolving", label: "Resolving", phases: ["resolving", "failed"] },
  { key: "resolved", label: "Resolved", phases: ["resolved_yes", "resolved_no"] },
] as const satisfies readonly { key: string; label: string; phases: readonly MarketPhase[] }[];
type TabKey = (typeof TABS)[number]["key"];

export default function MarketsPage({ searchParams }: PageProps<"/markets">) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-10 pb-20">
      <h1 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">Outage markets</h1>
      <p className="mt-2 max-w-xl text-muted-foreground">
        Each market asks whether a service goes down inside a time window. Prices are the odds of an outage.
      </p>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading markets…</p>}>
        <MarketList searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function MarketList({ searchParams }: Pick<PageProps<"/markets">, "searchParams">) {
  await connection();
  const tabParam = (await searchParams).tab;
  const tab: TabKey = TABS.some((t) => t.key === tabParam) ? (tabParam as TabKey) : "open";
  const markets = await listMarkets();
  const byTab = Object.fromEntries(
    TABS.map((t) => [
      t.key,
      markets.filter((m) => (t.phases as readonly MarketPhase[]).includes(marketPhase(m))),
    ]),
  ) as Record<TabKey, typeof markets>;
  const shown = byTab[tab];
  const batch = shown.flatMap((m) => (m.market_pda ? [m.market_pda] : []));

  return (
    <>
      <AutoRefresh everyMs={60_000} />
      <nav aria-label="Market status" className="mt-8 flex gap-1 border-b border-border">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={t.key === "open" ? "/markets" : `/markets?tab=${t.key}`}
            aria-current={t.key === tab ? "page" : undefined}
            className={cn(
              "-mb-px border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground",
              t.key === tab && "border-yes text-foreground",
            )}
          >
            {t.label} <span className="tabular font-mono text-xs">{byTab[t.key].length}</span>
          </Link>
        ))}
      </nav>
      {shown.length === 0 ? (
        <p className="mt-8 max-w-md text-sm leading-relaxed text-muted-foreground">{EMPTY[tab]}</p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((m) => (
            <MarketCard key={m.id} market={m} batch={batch} />
          ))}
        </div>
      )}
    </>
  );
}

const EMPTY: Record<TabKey, string> = {
  open: "No markets are open right now. New outage markets appear here as soon as they are created.",
  resolving: "No markets are waiting on resolution.",
  resolved: "No markets have resolved yet. Each resolved market links to its evidence and on-chain record.",
};
