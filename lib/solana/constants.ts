import { PublicKey } from "@solana/web3.js";
import { publicVars } from "@/lib/env";

/** pm-AMM devnet deployment (@pm-amm/sdk llms.txt, predict-pm-amm.dev/hackathon.md). */
export const DEVNET_PROGRAM_ID = "GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y";
/** Devnet mock USDC (mUSDC), 6 decimals. */
export const DEVNET_USDC_MINT = "3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ";
/** Mainnet USDC: refusing it is the second guard against real-money trades. */
const MAINNET_USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

export const USDC_DECIMALS = 6;
export const MARKET_ACCOUNT_SIZE = 443;
export const MIN_MARKET_DURATION_SECS = 300;
export const DEFAULT_SLIPPAGE_BPS = 100;
export const SWAP_FEE_BPS = 200;

export function programId(): PublicKey {
  const id = publicVars("NEXT_PUBLIC_PMAMM_PROGRAM_ID").NEXT_PUBLIC_PMAMM_PROGRAM_ID;
  if (id !== DEVNET_PROGRAM_ID) throw new Error(`Unexpected pm-AMM program id ${id}`);
  return new PublicKey(id);
}

export function usdcMint(): PublicKey {
  const mint = publicVars("NEXT_PUBLIC_USDC_MINT").NEXT_PUBLIC_USDC_MINT;
  if (mint === MAINNET_USDC_MINT || mint !== DEVNET_USDC_MINT) {
    throw new Error(`Refusing collateral mint ${mint}: only devnet mUSDC is allowed`);
  }
  return new PublicKey(mint);
}

export function explorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=devnet`;
}

export function explorerAddressUrl(address: string): string {
  return `https://explorer.solana.com/address/${address}?cluster=devnet`;
}
