import { Clock } from "lucide-react";
import Link from "next/link";
import { ServiceMark } from "@/components/service/ServiceMark";
import type { MarketWithService } from "@/lib/db/queries";
import { formatUtc, marketPhase, PHASE_LABEL } from "@/lib/markets";
import { cn } from "@/lib/utils";
import { Countdown } from "./Countdown";
import { MarketOdds } from "./MarketOdds";
import { PhaseBadge } from "./PhaseBadge";

export function MarketCard({ market, batch }: { market: MarketWithService; batch: string[] }) {
  const phase = marketPhase(market);
  const resolved = phase === "resolved_yes" || phase === "resolved_no";
  return (
    <Link
      href={`/markets/${market.id}`}
      className="panel-link group flex min-w-0 flex-col gap-4 p-5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <div className="flex items-center gap-3">
        <ServiceMark name={market.service.name} />
        <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">{market.service.name}</span>
        <PhaseBadge phase={phase} />
      </div>
      <h3 className="leading-snug font-medium text-balance">{market.question}</h3>
      <div className="mt-auto">
        {market.market_pda && phase === "open" ? (
          <MarketOdds pda={market.market_pda} batch={batch} />
        ) : resolved ? (
          <p className={cn("text-sm font-medium", phase === "resolved_yes" ? "text-yes" : "text-no")}>
            {PHASE_LABEL[phase]}
            <span className="font-normal text-muted-foreground"> on {formatUtc(market.resolved_at ?? market.window_end)}</span>
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Ended {formatUtc(market.window_end)}</p>
        )}
      </div>
      {phase === "open" && (
        <p className="-mt-1 flex items-center gap-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
          <Clock className="size-3.5" aria-hidden />
          Closes in <Countdown to={market.window_end} />
        </p>
      )}
    </Link>
  );
}
