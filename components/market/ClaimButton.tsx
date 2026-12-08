"use client";

import { mapAnchorError } from "@pm-amm/sdk";
import { PublicKey } from "@solana/web3.js";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useBurnerWallet } from "@/components/wallet/BurnerWalletProvider";
import { useActiveWallet } from "@/components/wallet/useActiveWallet";
import { explorerTxUrl } from "@/lib/solana/constants";
import { formatUsdc } from "@/lib/solana/format";
import { signingClient } from "@/lib/solana/pmamm";
import { cn } from "@/lib/utils";

function claimError(err: unknown): string {
  const mapped = mapAnchorError(err);
  if (mapped) return mapped.msg ?? mapped.name;
  const msg = err instanceof Error ? err.message : String(err);
  if (/User rejected/i.test(msg)) return "You cancelled the transaction in your wallet.";
  if (/insufficient lamports|0x1\b/i.test(msg)) return "Not enough SOL to pay the network fee.";
  return msg.length > 160 ? `${msg.slice(0, 160)}…` : msg;
}

/**
 * Redeems every winning token the active wallet holds in a resolved market,
 * 1 mUSDC each (pm-AMM `claim_winnings`).
 */
export function ClaimButton({
  marketPda,
  amount,
  className,
  size = "default",
}: {
  marketPda: string;
  /** Winning tokens held (human units): shown on the button. */
  amount: number;
  className?: string;
  size?: "default" | "sm" | "lg";
}) {
  const { wallet, kind } = useActiveWallet();
  const burner = useBurnerWallet();
  const queryClient = useQueryClient();
  const [submitting, setSubmitting] = useState(false);

  async function claim() {
    if (!wallet) return;
    setSubmitting(true);
    try {
      const sig = await signingClient(wallet).send.claimWinnings(new PublicKey(marketPda));
      toast.success(`Claimed ${formatUsdc(amount)} mUSDC`, {
        action: { label: "View transaction", onClick: () => window.open(explorerTxUrl(sig), "_blank", "noopener") },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["balances"] }),
        queryClient.invalidateQueries({ queryKey: ["position", marketPda] }),
        queryClient.invalidateQueries({ queryKey: ["positions"] }),
        kind === "burner" ? burner.refresh() : Promise.resolve(),
      ]);
    } catch (err) {
      toast.error("Claim failed", { description: claimError(err) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Button
      type="button"
      size={size}
      className={cn("bg-up text-background hover:bg-up/85", className)}
      disabled={!wallet || submitting || amount <= 0}
      onClick={() => void claim()}
    >
      {submitting ? <Loader2 className="animate-spin" aria-hidden /> : null}
      {submitting ? "Claiming…" : `Claim ${formatUsdc(amount)} mUSDC`}
    </Button>
  );
}
