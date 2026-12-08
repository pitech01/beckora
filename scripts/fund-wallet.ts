/** Funds the resolver wallet with mUSDC (+ SOL when low) from the pm-AMM devnet faucet. */
import { LAMPORTS_PER_SOL } from "@solana/web3.js";
import { serverVars } from "@/lib/env";
import { getConnection } from "@/lib/solana/connection";
import { claimFaucet, getBalances } from "@/lib/solana/faucet";
import { resolverKeypair } from "@/lib/solana/resolver";

const MIN_SOL = 0.5; // each market creation costs ~0.05 SOL

async function main() {
  const env = serverVars("PMAMM_FAUCET_URL", "RESOLVER_SECRET_KEY");
  const connection = getConnection();
  const owner = resolverKeypair().publicKey;
  console.log("Resolver:", owner.toBase58());
  console.log("Before:", await getBalances(connection, owner));

  const faucet = await claimFaucet(env.PMAMM_FAUCET_URL, owner);
  if (faucet.funded) {
    await connection.confirmTransaction(faucet.signature, "confirmed");
    console.log(`Faucet: +${faucet.usdc} mUSDC, +${faucet.sol} SOL (tx ${faucet.signature})`);
  } else {
    const wait = faucet.retryAfterSecs ? ` (retry in ${Math.ceil(faucet.retryAfterSecs / 60)} min)` : "";
    console.warn(`Faucet: not funded: ${faucet.reason}${wait}`);
  }

  const { sol } = await getBalances(connection, owner);
  if (sol < MIN_SOL) {
    try {
      const sig = await connection.requestAirdrop(owner, 1 * LAMPORTS_PER_SOL);
      await connection.confirmTransaction(sig, "confirmed");
      console.log("Airdrop: +1 SOL");
    } catch (err) {
      console.warn(
        `Airdrop failed (${err instanceof Error ? err.message : err}).\n` +
          `Fund it manually with devnet SOL: https://faucet.solana.com  → ${owner.toBase58()}`,
      );
    }
  }
  console.log("After:", await getBalances(connection, owner));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
