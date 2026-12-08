"use client";

import { useActiveWallet } from "@/components/wallet/useActiveWallet";
import { formatUsdc } from "@/lib/solana/format";
import { ClaimButton } from "./ClaimButton";
import { unreachable } from "./useMarketStates";
import { usePosition } from "./usePosition";

/** After resolution: what the active wallet holds in this market and a claim button for the winning side. */
export function PayoutPanel({ marketPda, outcome }: { marketPda: string; outcome: "YES" | "NO" }) {
  const { wallet } = useActiveWallet();
  const position = usePosition(marketPda, wallet?.publicKey ?? null);
  const winning = outcome === "YES" ? (position.data?.yes ?? 0) : (position.data?.no ?? 0);
  const losing = outcome === "YES" ? (position.data?.no ?? 0) : (position.data?.yes ?? 0);
  const loser = outcome === "YES" ? "NO" : "YES";

  let body: React.ReactNode;
  if (!wallet) body = <p className="text-muted-foreground">Setting up your wallet…</p>;
  else if (unreachable(position)) body = <p className="text-muted-foreground">Couldn&rsquo;t read your position. It retries every 30 seconds.</p>;
  else if (position.isLoading) body = <p className="text-muted-foreground">Checking your position…</p>;
  else if (winning > 0)
    body = (
      <>
        <p>
          You hold <span className="tabular font-mono">{formatUsdc(winning)}</span> winning {outcome} tokens, worth 1 mUSDC each.
        </p>
        <ClaimButton marketPda={marketPda} amount={winning} size="lg" className="mt-3 h-10 w-full" />
      </>
    );
  else if (losing > 0)
    body = (
      <p className="text-muted-foreground">
        Your <span className="tabular font-mono">{formatUsdc(losing)}</span> {loser} tokens didn&rsquo;t win and pay nothing.
      </p>
    );
  else body = <p className="text-muted-foreground">You have nothing to claim in this market.</p>;

  return (
    <section aria-labelledby="payout-heading" className="panel p-4 text-sm">
      <h2 id="payout-heading" className="mb-2 font-medium">
        Your payout
      </h2>
      {body}
    </section>
  );
}
