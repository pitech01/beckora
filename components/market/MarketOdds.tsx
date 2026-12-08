"use client";

import { formatCents, formatPct } from "@/lib/solana/format";
import { cn } from "@/lib/utils";
import { OddsRail } from "./OddsRail";
import { unreachable, useMarketStates } from "./useMarketStates";
import { useTween } from "./useTween";

/** Compact live odds for cards: YES/NO probabilities, the rail, and token prices. */
export function MarketOdds({
  pda,
  batch,
  className,
  thick,
  delayMs,
}: {
  pda: string;
  batch?: string[];
  className?: string;
  thick?: boolean;
  delayMs?: number;
}) {
  const query = useMarketStates(batch ?? [pda]);
  const live = query.data?.get(pda);
  const { value: yes } = useTween(live?.state.price);
  if (unreachable(query)) return <p className={cn("text-sm text-muted-foreground", className)}>Prices unavailable right now</p>;
  if (query.data && !live) return <p className={cn("text-sm text-muted-foreground", className)}>Not on chain</p>;
  return (
    <div className={className}>
      <div className="mb-2 flex items-baseline justify-between text-sm">
        <span className="text-yes">
          YES <span className="tabular font-mono text-base font-medium">{yes === undefined ? "…" : formatPct(yes, 0)}</span>
        </span>
        <span className="text-no">
          <span className="tabular font-mono text-base font-medium">{yes === undefined ? "…" : formatPct(1 - yes, 0)}</span> NO
        </span>
      </div>
      <OddsRail yes={live?.state.price} thick={thick} delayMs={delayMs} />
      <div className="tabular mt-1.5 flex justify-between font-mono text-xs text-muted-foreground">
        <span>{yes === undefined ? "" : `${formatCents(yes)} per token`}</span>
        <span>{yes === undefined ? "" : `${formatCents(1 - yes)} per token`}</span>
      </div>
    </div>
  );
}
