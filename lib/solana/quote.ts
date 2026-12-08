/**
 * Swap quotes for pm-AMM markets. Ported from the official builder-kit helpers
 * (https://predict-pm-amm.dev/helpers/pm-amm-helpers.ts). The SDK's own
 * `estimateSwapOutput` is fee-unaware and ignores accrual, which causes
 * SlippageExceeded (6007), so all trading goes through these functions.
 */
import type { MarketAccount, SwapDirection } from "@pm-amm/sdk";
import { capitalPhi, i80f48ToNumber, phi } from "@pm-amm/sdk/math";
import { DEFAULT_SLIPPAGE_BPS, SWAP_FEE_BPS } from "./constants";

const Z_CLAMP = 5.9; // the program clamps the sell-side z to ±5.9

export interface MarketState {
  /** YES / NO reserves rescaled to `now` (raw 6-dp units). */
  x: number;
  y: number;
  lEff: number;
  /** YES price in [0, 1] (the winning side once resolved). */
  price: number;
  secondsLeft: number;
  expired: boolean;
  resolved: boolean;
  winner: "yes" | "no" | null;
}

export type MarketLike = Pick<
  MarketAccount,
  "endTs" | "lZero" | "lastAccrualTs" | "reserveYes" | "reserveNo" | "winningSide" | "resolved"
>;

const nowSecs = () => Math.floor(Date.now() / 1000);

/** State of a market as the program would see it at `now` (after accrual). */
export function marketState(m: MarketLike, now = nowSecs()): MarketState {
  const endTs = m.endTs.toNumber();
  const lZero = i80f48ToNumber(m.lZero);
  const secondsLeft = Math.max(endTs - now, 0);
  const lEff = lZero * Math.sqrt(Math.max(endTs - now, 1));
  const lLast = lZero * Math.sqrt(Math.max(endTs - m.lastAccrualTs.toNumber(), 1));
  const scale = lLast > 0 ? lEff / lLast : 0;
  const x = i80f48ToNumber(m.reserveYes) * scale;
  const y = i80f48ToNumber(m.reserveNo) * scale;
  const winner = m.winningSide === 1 ? "yes" : m.winningSide === 2 ? "no" : null;
  const price = winner ? (winner === "yes" ? 1 : 0) : lEff > 0 ? capitalPhi((y - x) / lEff) : 0.5;
  return { x, y, lEff, price, secondsLeft, expired: secondsLeft === 0, resolved: m.resolved, winner };
}

const base = (u: number) => u * capitalPhi(u) + phi(u);

/** Solve f(u) = target by bisection (f monotonic). */
function solveU(f: (u: number) => number, target: number, increasing: boolean): number {
  let lo = -40;
  let hi = 40;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const v = f(mid);
    if (increasing ? v < target : v > target) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}
const xFromY = (y: number, L: number) => y - L * solveU(base, y / L, true);
const yFromX = (x: number, L: number) => x + solveU((v) => base(v) - v, x / L, false) * L;

/** Gross curve output for `dIn` (raw units, after the input fee). */
function curveOut(s: MarketState, dir: SwapDirection, dIn: number): number {
  const { x, y, lEff: L } = s;
  const clampZ = (z: number) => Math.max(-Z_CLAMP, Math.min(Z_CLAMP, z));
  switch (dir) {
    case "usdcToYes":
      return dIn + (x - xFromY(y + dIn, L));
    case "usdcToNo":
      return dIn + (y - yFromX(x + dIn, L));
    case "yesToUsdc":
      return y - L * base(clampZ((y - x - dIn) / L));
    case "noToUsdc": {
      const z = clampZ((y - x + dIn) / L);
      return x - L * (base(z) - z);
    }
    case "yesToNo":
      return y - yFromX(x + dIn, L);
    case "noToYes":
      return x - xFromY(y + dIn, L);
  }
}

export interface SwapQuote {
  /** What the user receives, raw 6-dp units (net of the 2% fee). */
  out: number;
  /** Fee charged on the USDC leg, raw units. */
  fee: number;
  /** out / amountIn. */
  avgPrice: number;
}

/** Exact quote for `client.send.swap(market, direction, amountIn, minOutput)`; amountIn in raw units. */
export function quoteSwap(m: MarketLike, direction: SwapDirection, amountIn: number, now = nowSecs()): SwapQuote {
  const s = marketState(m, now);
  if (s.resolved || s.expired) throw new Error("Market is resolved or expired: trading is closed");
  const usdcIn = direction === "usdcToYes" || direction === "usdcToNo";
  const usdcOut = direction === "yesToUsdc" || direction === "noToUsdc";
  const feeIn = usdcIn ? Math.floor((amountIn * SWAP_FEE_BPS) / 10_000) : 0;
  const gross = Math.max(Math.floor(curveOut(s, direction, amountIn - feeIn)), 0);
  const feeOut = usdcOut ? Math.floor((gross * SWAP_FEE_BPS) / 10_000) : 0;
  const out = gross - feeOut;
  return { out, fee: feeIn + feeOut, avgPrice: amountIn > 0 ? out / amountIn : 0 };
}

/**
 * Price impact of a buy: how much worse the average fill (fee excluded) is than
 * the current price of the side bought. 0.05 = paying 5% above the current price.
 */
export function priceImpact(spotPrice: number, q: Pick<SwapQuote, "out" | "fee">, amountIn: number): number {
  if (spotPrice <= 0 || q.out <= 0) return 0;
  const avgExFee = (amountIn - q.fee) / q.out;
  return Math.max(0, avgExFee / spotPrice - 1);
}

/** Slippage presets offered in the trade ticket (basis points); the PRD allows 1% to 5%. */
export const SLIPPAGE_OPTIONS_BPS = [100, 200, 500] as const;

/** `minOutput` for a swap with `slippageBps` tolerance (default 1%). */
export function minOutput(q: SwapQuote, slippageBps = DEFAULT_SLIPPAGE_BPS): number {
  return Math.floor((q.out * (10_000 - slippageBps)) / 10_000);
}
