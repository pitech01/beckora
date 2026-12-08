import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { LAMPORTS_PER_SOL, type Connection, type PublicKey } from "@solana/web3.js";
import { usdcMint } from "./constants";

export type FaucetResult =
  | { funded: true; signature: string; usdc: number; sol: number }
  | { funded: false; reason: string; retryAfterSecs?: number };

/** Claims 1,000 mUSDC (and SOL when low, during the hackathon) from the pm-AMM devnet faucet. */
export async function claimFaucet(faucetUrl: string, wallet: PublicKey): Promise<FaucetResult> {
  const res = await fetch(faucetUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet: wallet.toBase58(), role: "player" }),
    signal: AbortSignal.timeout(30_000),
  });
  const body = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    signature?: string;
    amount?: number;
    sol?: number;
    error?: string;
  };
  if (!res.ok || !body.ok || !body.signature) {
    const retry = Number(res.headers.get("retry-after"));
    return {
      funded: false,
      reason: body.error ?? `Faucet returned HTTP ${res.status}`,
      retryAfterSecs: Number.isFinite(retry) && retry > 0 ? retry : undefined,
    };
  }
  return { funded: true, signature: body.signature, usdc: body.amount ?? 0, sol: body.sol ?? 0 };
}

export interface Balances {
  sol: number;
  usdc: number;
}

export async function getBalances(connection: Connection, owner: PublicKey): Promise<Balances> {
  const ata = getAssociatedTokenAddressSync(usdcMint(), owner);
  const [lamports, token] = await Promise.all([
    connection.getBalance(owner),
    connection.getTokenAccountBalance(ata).catch(() => null),
  ]);
  return { sol: lamports / LAMPORTS_PER_SOL, usdc: token?.value.uiAmount ?? 0 };
}
