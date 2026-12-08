import { LAMPORTS_PER_SOL, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import { getConnection } from "@/lib/solana/connection";
import { claimFaucet } from "@/lib/solana/faucet";
import { resolverKeypair } from "@/lib/solana/resolver";

const bodySchema = z.object({ pubkey: z.string().min(32).max(44) });
const LOW_SOL = 0.01;
const TOP_UP_SOL = 0.02;
const MAX_TOP_UPS_PER_IP_PER_HOUR = 3;

// Best-effort, per-instance limit so the resolver's SOL can't be drained by scripted calls.
const topUps = new Map<string, number[]>();
function allowTopUp(ip: string): boolean {
  const hourAgo = Date.now() - 3_600_000;
  const recent = (topUps.get(ip) ?? []).filter((t) => t > hourAgo);
  if (recent.length >= MAX_TOP_UPS_PER_IP_PER_HOUR) return false;
  topUps.set(ip, [...recent, Date.now()]);
  return true;
}

/**
 * Funds a burner wallet: 1,000 mUSDC from the pm-AMM devnet faucet (1 claim/wallet/hour),
 * plus 0.02 SOL from the resolver wallet if the burner still can't pay fees.
 */
export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Body must be { pubkey }" }, { status: 400 });

  let owner: PublicKey;
  try {
    owner = new PublicKey(parsed.data.pubkey);
  } catch {
    return Response.json({ error: "Invalid public key" }, { status: 400 });
  }

  const connection = getConnection();
  const faucet = await claimFaucet(serverEnv().PMAMM_FAUCET_URL, owner);
  if (faucet.funded) await connection.confirmTransaction(faucet.signature, "confirmed");

  let solTopUp: string | null = null;
  const lamports = await connection.getBalance(owner);
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (lamports < LOW_SOL * LAMPORTS_PER_SOL && allowTopUp(ip)) {
    const resolver = resolverKeypair();
    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: resolver.publicKey,
        toPubkey: owner,
        lamports: Math.round(TOP_UP_SOL * LAMPORTS_PER_SOL),
      }),
    );
    solTopUp = await sendAndConfirmTransaction(connection, tx, [resolver], { commitment: "confirmed" });
  }

  if (!faucet.funded) {
    return Response.json(
      { error: faucet.reason, retryAfterSecs: faucet.retryAfterSecs ?? null, solTopUp },
      { status: faucet.retryAfterSecs ? 429 : 502 },
    );
  }
  return Response.json({ ok: true, faucetTx: faucet.signature, usdc: faucet.usdc, solTopUp });
}
