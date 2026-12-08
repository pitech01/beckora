import { Connection } from "@solana/web3.js";
import { publicVars } from "@/lib/env";

/** Throws unless the RPC URL is a devnet endpoint (the pm-AMM program also lives on mainnet). */
export function assertDevnetRpc(url: string): void {
  // The hostname must say devnet: a query or path containing "devnet" doesn't count.
  const host = new URL(url).hostname.toLowerCase();
  if (!host.split(/[.-]/).includes("devnet")) {
    throw new Error(`Refusing non-devnet RPC URL. Beckora is devnet-only. Got: ${host}`);
  }
}

let cached: Connection | undefined;
export function getConnection(): Connection {
  if (cached) return cached;
  const url = publicVars("NEXT_PUBLIC_RPC_URL").NEXT_PUBLIC_RPC_URL;
  assertDevnetRpc(url);
  cached = new Connection(url, "confirmed");
  return cached;
}
