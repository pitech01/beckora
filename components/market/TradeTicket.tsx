"use client";

import { mapAnchorError, type SwapDirection } from "@pm-amm/sdk";
import { PublicKey } from "@solana/web3.js";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useBurnerWallet } from "@/components/wallet/BurnerWalletProvider";
import { useActiveWallet } from "@/components/wallet/useActiveWallet";
import { explorerTxUrl } from "@/lib/solana/constants";
import { formatCents, formatPct, formatUsdc, fromRawUsdc, toRawUsdc } from "@/lib/solana/format";
import { signingClient } from "@/lib/solana/pmamm";
import { minOutput, priceImpact, quoteSwap, SLIPPAGE_OPTIONS_BPS, type SwapQuote } from "@/lib/solana/quote";
import { cn } from "@/lib/utils";
import { useBalances, usePosition } from "./usePosition";
import { unreachable, useMarketStates } from "./useMarketStates";

type Side = "yes" | "no";
const DIRECTION: Record<Side, SwapDirection> = { yes: "usdcToYes", no: "usdcToNo" };
const PRESETS = [5, 10, 25];
const SLIPPAGE_KEY = "beckora:slippage-bps";
/** Above this price impact the ticket warns before you buy. */
const HIGH_IMPACT = 0.1;

const DEFAULT_SLIPPAGE = SLIPPAGE_OPTIONS_BPS[0];
const slippageListeners = new Set<() => void>();
/** Fallback when storage is blocked (private mode): the choice still applies until reload. */
let slippageInMemory: number | null = null;

function readSlippage(): number {
  try {
    const saved = Number(localStorage.getItem(SLIPPAGE_KEY));
    if ((SLIPPAGE_OPTIONS_BPS as readonly number[]).includes(saved)) return saved;
  } catch {
    // storage unavailable
  }
  return slippageInMemory ?? DEFAULT_SLIPPAGE;
}

function subscribeSlippage(onChange: () => void): () => void {
  slippageListeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    slippageListeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

function writeSlippage(bps: number): void {
  slippageInMemory = bps;
  try {
    localStorage.setItem(SLIPPAGE_KEY, String(bps));
  } catch {
    // not remembered across reloads, still applied now
  }
  slippageListeners.forEach((l) => l());
}

/** Max slippage the viewer picked, remembered in this browser only (default 1%). */
function useSlippageBps(): [number, (bps: number) => void] {
  const bps = useSyncExternalStore(subscribeSlippage, readSlippage, () => DEFAULT_SLIPPAGE);
  return [bps, writeSlippage];
}

function errorMessage(err: unknown): string {
  const mapped = mapAnchorError(err);
  if (mapped?.name === "SlippageExceeded") return "The price moved before your trade landed. Check the new quote and try again.";
  if (mapped) return mapped.msg ?? mapped.name;
  const msg = err instanceof Error ? err.message : String(err);
  if (/User rejected/i.test(msg)) return "You cancelled the transaction in your wallet.";
  if (/insufficient lamports|0x1\b/i.test(msg)) return "Not enough SOL to pay the network fee.";
  return msg.length > 160 ? `${msg.slice(0, 160)}…` : msg;
}

export function TradeTicket({ marketPda }: { marketPda: string }) {
  const amountId = useId();
  const queryClient = useQueryClient();
  const { wallet, kind } = useActiveWallet();
  const burner = useBurnerWallet();
  const owner = wallet?.publicKey ?? null;
  const market = useMarketStates([marketPda]);
  const balances = useBalances(owner);
  const position = usePosition(marketPda, owner);

  const [side, setSide] = useState<Side>("yes");
  const [amountText, setAmountText] = useState("10");
  const [submitting, setSubmitting] = useState(false);
  const [slippageBps, setSlippageBps] = useSlippageBps();
  const slippageId = useId();

  const live = market.data?.get(marketPda);
  const amount = Number(amountText);
  const validAmount = Number.isFinite(amount) && amount >= 0.1;
  const closed = !!live && (live.state.resolved || live.state.expired);

  const quote = useMemo<SwapQuote | null>(() => {
    if (!live || closed || !validAmount) return null;
    try {
      return quoteSwap(live.account, DIRECTION[side], toRawUsdc(amount));
    } catch {
      return null;
    }
  }, [live, closed, validAmount, side, amount]);

  const usdc = balances.data?.usdc ?? 0;
  const tokens = quote ? fromRawUsdc(quote.out) : 0;
  const spot = live ? (side === "yes" ? live.state.price : 1 - live.state.price) : 0;
  const impact = quote && validAmount ? priceImpact(spot, quote, toRawUsdc(amount)) : 0;
  const noLiquidity = !!quote && quote.out <= 0;
  const tooMuch = validAmount && balances.data !== undefined && amount > usdc;

  let blocker: string | null = null;
  if (!wallet) blocker = kind === null && burner.status === "error" ? "Demo wallet unavailable" : "Setting up your wallet…";
  else if (!live && unreachable(market)) blocker = "Can't reach Solana devnet, retrying…";
  else if (market.isLoading) blocker = "Loading market…";
  else if (!live) blocker = "Market not found on chain";
  else if (closed) blocker = "Trading has closed";
  else if (!validAmount) blocker = "Enter at least 0.1 mUSDC";
  else if (tooMuch) blocker = "Not enough mUSDC";
  else if (noLiquidity) blocker = "No liquidity at this size";

  async function submit() {
    if (!wallet || !live || !quote || blocker) return;
    setSubmitting(true);
    try {
      // Re-quote against the freshest state right before sending.
      const fresh = quoteSwap(live.account, DIRECTION[side], toRawUsdc(amount));
      const sig = await signingClient(wallet).send.swap(
        new PublicKey(marketPda),
        DIRECTION[side],
        toRawUsdc(amount),
        minOutput(fresh, slippageBps),
      );
      toast.success(`Bought ${formatUsdc(fromRawUsdc(fresh.out))} ${side.toUpperCase()}`, {
        action: { label: "View transaction", onClick: () => window.open(explorerTxUrl(sig), "_blank", "noopener") },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["markets"] }),
        queryClient.invalidateQueries({ queryKey: ["balances"] }),
        queryClient.invalidateQueries({ queryKey: ["position", marketPda] }),
        kind === "burner" ? burner.refresh() : Promise.resolve(),
      ]);
    } catch (err) {
      toast.error("Trade failed", { description: errorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  }

  const sideClass = (s: Side) => (side === s ? "text-background" : "text-muted-foreground hover:text-foreground");

  return (
    <section aria-labelledby="ticket-heading" className="panel p-5">
      <h2 id="ticket-heading" className="sr-only">
        Trade
      </h2>
      <div role="radiogroup" aria-label="Outcome" className="relative grid grid-cols-2 gap-1.5 rounded-xl border border-border bg-background/60 p-1.5">
        {/* The selected side's colour slides under the buttons when you switch. */}
        <span
          aria-hidden
          className={cn(
            "absolute top-1.5 bottom-1.5 left-1.5 w-[calc(50%-9px)] rounded-lg transition-[translate,background-color] duration-300 ease-[cubic-bezier(0.3,0.8,0.3,1)]",
            side === "yes" ? "translate-x-0 bg-yes" : "translate-x-[calc(100%+6px)] bg-no",
          )}
        />
        {(["yes", "no"] as Side[]).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={side === s}
            onClick={() => setSide(s)}
            className={cn(
              "relative z-10 rounded-lg py-2.5 text-sm font-semibold transition-colors duration-300 focus-visible:outline-2 focus-visible:outline-ring",
              sideClass(s),
            )}
          >
            Buy {s.toUpperCase()}
            {live && !closed && (
              <span className="tabular ml-1.5 font-mono opacity-80">
                {formatCents(s === "yes" ? live.state.price : 1 - live.state.price)}
              </span>
            )}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {side === "yes"
          ? "YES pays 1 mUSDC per token if the service goes down in the window. Use it to hedge."
          : "NO pays 1 mUSDC per token if the service stays up through the window."}
      </p>

      <label htmlFor={amountId} className="mt-4 block text-sm">
        Amount
      </label>
      <div className="relative mt-1.5">
        <Input
          id={amountId}
          inputMode="decimal"
          value={amountText}
          onChange={(e) => setAmountText(e.target.value.replace(/[^\d.]/g, ""))}
          className="tabular h-12 rounded-xl bg-background/60 pr-16 font-mono text-lg"
          aria-describedby={`${amountId}-balance`}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground">
          mUSDC
        </span>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex gap-1">
          {PRESETS.map((p) => (
            <Button key={p} type="button" variant="outline" size="xs" className="rounded-none px-2.5" onClick={() => setAmountText(String(p))}>
              {p}
            </Button>
          ))}
        </div>
        <span id={`${amountId}-balance`} className="tabular font-mono text-xs text-muted-foreground">
          {balances.data ? `${formatUsdc(usdc)} available` : ""}
        </span>
      </div>

      <dl className="mt-4 space-y-1.5 border-t border-border pt-3 text-sm">
        <Row label="You receive" value={quote && !noLiquidity ? `${formatUsdc(tokens)} ${side.toUpperCase()}` : "–"} />
        <Row
          label="Average price"
          value={quote && !noLiquidity && amount > 0 ? formatCents(amount / tokens) : "–"}
        />
        <Row
          label={side === "yes" ? "Payout if it goes down" : "Payout if it stays up"}
          value={quote && !noLiquidity ? `${formatUsdc(tokens)} mUSDC` : "–"}
          strong
        />
        <Row
          label="Price impact"
          value={quote && !noLiquidity ? formatPct(impact, impact < 0.001 ? 2 : 1) : "–"}
          tone={impact >= HIGH_IMPACT ? "warn" : undefined}
        />
        <Row label="Fee (2%)" value={quote ? `${formatUsdc(fromRawUsdc(quote.fee))} mUSDC` : "–"} />
      </dl>
      {quote && !noLiquidity && impact >= HIGH_IMPACT && (
        <p className="mt-2 text-xs text-degraded">
          This order moves the price a lot: you pay {formatPct(impact, 1)} more per token than the current price. A smaller
          amount gets a better average price.
        </p>
      )}

      <div className="mt-4 flex items-center justify-between gap-3">
        <span id={slippageId} className="text-sm text-muted-foreground">
          Max slippage
        </span>
        <div role="radiogroup" aria-labelledby={slippageId} className="flex gap-1">
          {SLIPPAGE_OPTIONS_BPS.map((bps) => (
            <button
              key={bps}
              type="button"
              role="radio"
              aria-checked={slippageBps === bps}
              onClick={() => setSlippageBps(bps)}
              className={cn(
                "tabular rounded-none border px-2.5 py-0.5 font-mono text-xs transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                slippageBps === bps
                  ? "border-foreground/40 bg-secondary text-foreground"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {bps / 100}%
            </button>
          ))}
        </div>
      </div>

      <Button
        type="button"
        size="lg"
        className={cn(
          "mt-4 h-12 w-full rounded-xl text-[15px] font-semibold",
          side === "yes" ? "bg-yes text-background hover:bg-yes/90" : "bg-no text-background hover:bg-no/90",
        )}
        disabled={!!blocker || submitting}
        onClick={() => void submit()}
      >
        {submitting ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {submitting ? "Confirming…" : (blocker ?? `Buy ${side.toUpperCase()} for ${formatUsdc(amount)} mUSDC`)}
      </Button>
      <p className="mt-2 text-xs text-muted-foreground">
        {kind === "adapter"
          ? "Signing with your connected wallet on devnet."
          : "Signing with your demo wallet. Devnet play money, no real value."}{" "}
        If the price moves more than {slippageBps / 100}% before your trade lands, it fails and nothing is spent.
      </p>

      {position.data && (position.data.yes > 0 || position.data.no > 0) && (
        <p className="tabular mt-3 border-t border-border pt-3 font-mono text-sm">
          You hold <span className="text-yes">{formatUsdc(position.data.yes)} YES</span> and{" "}
          <span className="text-no">{formatUsdc(position.data.no)} NO</span>
        </p>
      )}
    </section>
  );
}

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: "warn" }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn("tabular font-mono", strong && "text-foreground font-medium", tone === "warn" && "text-degraded")}>
        {value}
      </dd>
    </div>
  );
}
