"use client";

import { cn } from "@/lib/utils";
import { unreachable, useMarketStates } from "./useMarketStates";
import { useTween } from "./useTween";

/** A market's live YES probability as a whole percent ("90%"), tweened; "–" until known. */
export function YesPct({ pda, batch, className }: { pda: string; batch?: string[]; className?: string }) {
  const query = useMarketStates(batch ?? [pda]);
  const price = query.data?.get(pda)?.state.price;
  const { value } = useTween(price);
  const known = value !== undefined && value !== null && !unreachable(query);
  return (
    <span className={cn("tabular font-mono", className)} aria-label={known ? `${Math.round(value * 100)} percent chance of YES` : "YES odds loading"}>
      {known ? `${Math.round(value * 100)}%` : "–"}
    </span>
  );
}
