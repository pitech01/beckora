"use client";

import type { MarketAccount } from "@pm-amm/sdk";
import { PublicKey } from "@solana/web3.js";
import { useQuery } from "@tanstack/react-query";
import { fetchMarkets, readOnlyClient } from "@/lib/solana/pmamm";
import { marketState, type MarketState } from "@/lib/solana/quote";

export interface LiveMarket {
  account: MarketAccount;
  state: MarketState;
}

export const MARKET_POLL_MS = 15_000;

/**
 * True when a query has never returned data and has failed at least once.
 * Stays true through background retries (React Query puts a never-loaded query
 * back to "pending" on each retry), and false while older data is still shown.
 */
export function unreachable(q: { data: unknown; errorUpdateCount: number }): boolean {
  return q.data === undefined && q.errorUpdateCount > 0;
}

/**
 * On-chain state for many markets in ONE RPC call, polled every 15 s and
 * paused while the tab is hidden. Components on the same page that pass the
 * same PDA list share one request.
 */
export function useMarketStates(pdas: string[]) {
  const key = [...new Set(pdas)].sort();
  return useQuery({
    queryKey: ["markets", key],
    enabled: key.length > 0,
    refetchInterval: MARKET_POLL_MS,
    refetchIntervalInBackground: false,
    queryFn: async () => {
      const accounts = await fetchMarkets(readOnlyClient(), key.map((k) => new PublicKey(k)));
      const out = new Map<string, LiveMarket>();
      accounts.forEach((account, i) => {
        if (account) out.set(key[i], { account, state: marketState(account) });
      });
      return out;
    },
  });
}
