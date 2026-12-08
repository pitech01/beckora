import { USDC_DECIMALS } from "./constants";

const SCALE = 10 ** USDC_DECIMALS;

/** Human mUSDC (e.g. 5.25) → raw 6-decimal integer units (5_250_000). */
export function toRawUsdc(human: number): number {
  return Math.round(human * SCALE);
}

/** Raw 6-decimal integer units → human mUSDC. */
export function fromRawUsdc(raw: number | bigint): number {
  return Number(raw) / SCALE;
}

export function formatUsdc(human: number, digits = 2): string {
  return human.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

/** 0.123 → "12.3%" */
export function formatPct(p: number, digits = 1): string {
  return `${(p * 100).toFixed(digits)}%`;
}

/** 0.123 → "12¢" */
export function formatCents(p: number): string {
  return `${Math.round(p * 100)}¢`;
}

export function shortAddress(addr: string, chars = 4): string {
  return `${addr.slice(0, chars)}…${addr.slice(-chars)}`;
}
