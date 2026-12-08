"use client";

import { formatCents } from "@/lib/solana/format";
import { cn } from "@/lib/utils";
import { unreachable, useMarketStates } from "./useMarketStates";

/**
 * Live YES price for `pda`. Pass the page's full PDA list as `batch` so every
 * price on the page comes from one shared RPC request.
 */
export function YesPrice({ pda, batch, className }: { pda: string; batch?: string[]; className?: string }) {
  const query = useMarketStates(batch ?? [pda]);
  const { data } = query;
  const live = data?.get(pda);
  if (unreachable(query)) return <span className={cn("text-muted-foreground", className)}>Price unavailable</span>;
  if (!data) return <span className={cn("text-muted-foreground", className)}>…</span>;
  if (!live) return <span className={cn("text-muted-foreground", className)}>Not on chain</span>;
  return (
    <span className={cn("tabular font-mono", className)}>
      <span className="text-yes">YES {formatCents(live.state.price)}</span>
    </span>
  );
}
