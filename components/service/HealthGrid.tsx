import Link from "next/link";
import { YesPrice } from "@/components/market/YesPrice";
import type { MarketWithService, ServiceHealth } from "@/lib/db/queries";
import { formatPct } from "@/lib/solana/format";
import { StatusLabel } from "./StatusLabel";
import { UptimeBar } from "./UptimeBar";

/** Live status of every monitored service, with its open market's YES price. */
export function HealthGrid({ rows, openMarkets }: { rows: ServiceHealth[]; openMarkets: MarketWithService[] }) {
  const pdas = openMarkets.flatMap((m) => (m.market_pda ? [m.market_pda] : []));
  const marketFor = (serviceId: number) => openMarkets.find((m) => m.service_id === serviceId && m.market_pda);

  return (
    <ul className="divide-y divide-border panel overflow-hidden">
      <li
        aria-hidden
        className="hidden gap-4 px-4 py-2 text-xs text-muted-foreground md:grid md:grid-cols-[minmax(9rem,1.1fr)_7rem_4.5rem_4.5rem_minmax(12rem,3fr)_6.5rem]"
      >
        <span>Service</span>
        <span>Now</span>
        <span className="text-right">Latency</span>
        <span className="text-right">24h</span>
        <span>Last 24 hours</span>
        <span className="text-right">Outage odds</span>
      </li>
      {rows.map((r) => {
        const market = marketFor(r.service.id);
        return (
          <li
            key={r.service.id}
            className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 px-4 py-3 md:grid-cols-[minmax(9rem,1.1fr)_7rem_4.5rem_4.5rem_minmax(12rem,3fr)_6.5rem] md:items-center"
          >
            <Link
              href={`/services/${r.service.slug}`}
              className="truncate font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring"
            >
              {r.service.name}
            </Link>
            <StatusLabel status={r.status} className="justify-self-end md:justify-self-start" />
            <span className="tabular hidden text-right font-mono text-sm text-muted-foreground md:block">
              {r.latencyMs !== null ? `${r.latencyMs} ms` : "–"}
            </span>
            <span className="tabular hidden text-right font-mono text-sm md:block">
              {r.uptime24h !== null ? formatPct(r.uptime24h, 2) : "–"}
            </span>
            <UptimeBar cells={r.cells} label={`${r.service.name}, last 24 hours`} className="col-span-2 md:col-span-1" />
            <div className="col-span-2 flex items-center justify-between gap-3 text-sm md:col-span-1 md:justify-end">
              <span className="tabular font-mono text-muted-foreground md:hidden">
                {r.latencyMs !== null ? `${r.latencyMs} ms` : "–"}
                {r.uptime24h !== null && <span className="text-foreground"> {formatPct(r.uptime24h, 2)} up</span>}
              </span>
              {market ? (
                <Link href={`/markets/${market.id}`} className="hover:underline">
                  <YesPrice pda={market.market_pda!} batch={pdas} />
                </Link>
              ) : (
                <span className="text-muted-foreground">No market</span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
