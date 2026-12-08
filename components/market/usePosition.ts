"use client";

import { getAssociatedTokenAddressSync, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import { useQuery } from "@tanstack/react-query";
import { getConnection } from "@/lib/solana/connection";
import { getBalances } from "@/lib/solana/faucet";
import { readOnlyClient } from "@/lib/solana/pmamm";

/** mUSDC + SOL balance of `owner` (shared cache with the connect button). */
export function useBalances(owner: PublicKey | null) {
  const key = owner?.toBase58() ?? null;
  return useQuery({
    queryKey: ["balances", key],
    enabled: !!key,
    refetchInterval: 30_000,
    queryFn: () => getBalances(getConnection(), owner!),
  });
}

/**
 * YES / NO holdings of `owner` across many markets in ONE RPC call
 * (all token accounts of the owner, matched against each market's mints).
 */
export function usePositions(marketPdas: string[], owner: PublicKey | null) {
  const key = owner?.toBase58() ?? null;
  const pdas = [...new Set(marketPdas)].sort();
  return useQuery({
    queryKey: ["positions", key, pdas],
    enabled: !!key && pdas.length > 0,
    refetchInterval: 30_000,
    queryFn: async () => {
      const client = readOnlyClient();
      const res = await getConnection().getParsedTokenAccountsByOwner(owner!, { programId: TOKEN_PROGRAM_ID });
      const byMint = new Map<string, number>();
      for (const { account } of res.value) {
        const info = account.data.parsed.info as { mint: string; tokenAmount: { uiAmount: number | null } };
        byMint.set(info.mint, (byMint.get(info.mint) ?? 0) + (info.tokenAmount.uiAmount ?? 0));
      }
      const out = new Map<string, { yes: number; no: number }>();
      for (const pda of pdas) {
        const market = new PublicKey(pda);
        out.set(pda, {
          yes: byMint.get(client.yesMint(market).toBase58()) ?? 0,
          no: byMint.get(client.noMint(market).toBase58()) ?? 0,
        });
      }
      return out;
    },
  });
}

/** YES / NO outcome tokens `owner` holds in one market (human units). */
export function usePosition(marketPda: string, owner: PublicKey | null) {
  const key = owner?.toBase58() ?? null;
  return useQuery({
    queryKey: ["position", marketPda, key],
    enabled: !!key,
    refetchInterval: 30_000,
    queryFn: async () => {
      const client = readOnlyClient();
      const market = new PublicKey(marketPda);
      const [yesAta, noAta] = [client.yesMint(market), client.noMint(market)].map((mint) =>
        getAssociatedTokenAddressSync(mint, owner!),
      );
      const conn = getConnection();
      const [yes, no] = await Promise.all(
        [yesAta, noAta].map((a) => conn.getTokenAccountBalance(a).catch(() => null)),
      );
      return { yes: yes?.value.uiAmount ?? 0, no: no?.value.uiAmount ?? 0 };
    },
  });
}
