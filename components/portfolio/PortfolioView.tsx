"use client";

import Link from "next/link";
import { ClaimButton } from "@/components/market/ClaimButton";
import { useBalances, usePositions } from "@/components/market/usePosition";
import { unreachable, useMarketStates } from "@/components/market/useMarketStates";
import { useActiveWallet } from "@/components/wallet/useActiveWallet";
import { formatUtc, PHASE_LABEL, type MarketPhase } from "@/lib/markets";
import { formatUsdc } from "@/lib/solana/format";
import { cn } from "@/lib/utils";

export interface PortfolioMarket {
  id: string;
  pda: string;
  question: string;
  service: string;
  phase: MarketPhase;
  outcome: "YES" | "NO" | null;
  windowEnd: string;
}

export function PortfolioView({ markets }: { markets: PortfolioMarket[] }) {
  const { wallet, kind } = useActiveWallet();
  const owner = wallet?.publicKey ?? null;
  const balances = useBalances(owner);
  const positions = usePositions(
    markets.map((m) => m.pda),
    owner,
  );
  const live = useMarketStates(markets.filter((m) => m.phase === "open").map((m) => m.pda));

  if (!wallet) return <p className="mt-8 text-muted-foreground">Setting up your wallet…</p>;

  const held = markets
    .map((m) => ({ ...m, pos: positions.data?.get(m.pda) ?? { yes: 0, no: 0 } }))
    .filter((m) => m.pos.yes > 0 || m.pos.no > 0);
  const claimable = held.reduce((s, m) => s + winning(m), 0);

  return (
    <>
      <dl className="mt-8 grid gap-3 sm:grid-cols-3">
        <Stat label="mUSDC balance" value={balances.data ? formatUsdc(balances.data.usdc) : "…"} />
        <Stat label="Markets with a position" value={positions.data ? String(held.length) : "…"} />
        <Stat label="Ready to claim" value={positions.data ? `${formatUsdc(claimable)} mUSDC` : "…"} highlight={claimable > 0} />
      </dl>
      <p className="mt-2 text-xs text-muted-foreground">
        {kind === "adapter" ? "Showing your connected wallet" : "Showing your demo wallet"}{" "}
        <span className="tabular font-mono">{owner!.toBase58()}</span> on devnet.
      </p>

      <section aria-labelledby="positions-heading" className="mt-8">
        <h2 id="positions-heading" className="text-lg font-medium">
          Positions
        </h2>
        {unreachable(positions) ? (
          <p className="mt-2 text-sm text-muted-foreground">Couldn&rsquo;t read your tokens from Solana. It retries every 30 seconds.</p>
        ) : positions.isLoading ? (
          <p className="mt-2 text-sm text-muted-foreground">Reading your tokens…</p>
        ) : held.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            You don&rsquo;t hold any outcome tokens right now. Claimed winnings are already in your mUSDC balance.{" "}
            <Link href="/markets" className="font-medium text-foreground underline-offset-4 hover:underline">
              Browse open markets
            </Link>
            .
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border panel overflow-hidden">
            {held.map((m) => {
              const price = live.data?.get(m.pda)?.state.price;
              const win = winning(m);
              const resolved = m.phase === "resolved_yes" || m.phase === "resolved_no";
              return (
                <li key={m.id} className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">
                      {m.service} · <span className={cn(statusClass(m.phase))}>{PHASE_LABEL[m.phase]}</span>
                      {m.phase === "open" && <> · closes {formatUtc(m.windowEnd)}</>}
                    </p>
                    <Link href={`/markets/${m.id}`} className="mt-0.5 block font-medium hover:underline">
                      {m.question}
                    </Link>
                    <p className="tabular mt-1 font-mono text-sm">
                      {m.pos.yes > 0 && <span className="text-yes">{formatUsdc(m.pos.yes)} YES</span>}
                      {m.pos.yes > 0 && m.pos.no > 0 && <span className="text-muted-foreground"> · </span>}
                      {m.pos.no > 0 && <span className="text-no">{formatUsdc(m.pos.no)} NO</span>}
                      {price !== undefined && (
                        <span className="text-muted-foreground">
                          {" "}
                          · worth ~{formatUsdc(m.pos.yes * price + m.pos.no * (1 - price))} mUSDC now
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="shrink-0 md:w-56 md:text-right">
                    {resolved && win > 0 ? (
                      <ClaimButton marketPda={m.pda} amount={win} className="w-full" />
                    ) : resolved ? (
                      <p className="text-sm text-muted-foreground">Didn&rsquo;t win, nothing to claim</p>
                    ) : m.phase === "open" ? (
                      <Link href={`/markets/${m.id}`} className="text-sm font-medium underline-offset-4 hover:underline">
                        Trade
                      </Link>
                    ) : (
                      <p className="text-sm text-muted-foreground">Waiting for resolution</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}

function winning(m: PortfolioMarket & { pos: { yes: number; no: number } }): number {
  if (m.phase === "resolved_yes") return m.pos.yes;
  if (m.phase === "resolved_no") return m.pos.no;
  return 0;
}

function statusClass(phase: MarketPhase): string {
  if (phase === "open") return "text-up";
  if (phase === "resolved_yes") return "text-yes";
  if (phase === "failed") return "text-degraded";
  return "";
}

function Stat({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="panel p-4">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("tabular mt-1 font-mono text-lg", highlight && "text-up")}>{value}</dd>
    </div>
  );
}
