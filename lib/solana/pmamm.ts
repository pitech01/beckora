import { AnchorProvider, type Wallet } from "@anchor-lang/core";
import { PmAmmClient, type MarketAccount } from "@pm-amm/sdk";
import type { Connection, PublicKey } from "@solana/web3.js";
import { getConnection } from "./connection";
import { programId, usdcMint } from "./constants";

/** Read-only client (queries, PDAs, no signing). Works in browser and server. */
export function readOnlyClient(connection: Connection = getConnection()): PmAmmClient {
  return PmAmmClient.readOnly(connection, programId(), usdcMint());
}

/** Anchor-compatible wallet: a wallet-adapter wallet, the burner, or a server keypair wallet. */
export type AnchorWallet = Pick<Wallet, "publicKey" | "signTransaction" | "signAllTransactions">;

/** Signing client for any Anchor-compatible wallet. */
export function signingClient(wallet: AnchorWallet, connection: Connection = getConnection()): PmAmmClient {
  const provider = new AnchorProvider(connection, wallet as Wallet, { commitment: "confirmed" });
  return PmAmmClient.fromProvider(provider, programId(), usdcMint());
}

/**
 * Read many markets in ONE RPC call (public devnet RPC rate-limits hard).
 * Returns null for addresses that aren't markets.
 */
export async function fetchMarkets(client: PmAmmClient, pdas: PublicKey[]): Promise<(MarketAccount | null)[]> {
  if (pdas.length === 0) return [];
  // The typed AccountFetcher doesn't expose fetchMultiple; the Anchor one does.
  const ns = client.program.account as unknown as {
    market: { fetchMultiple(a: PublicKey[]): Promise<(MarketAccount | null)[]> };
  };
  return ns.market.fetchMultiple(pdas);
}
