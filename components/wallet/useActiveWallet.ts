"use client";

import { useAnchorWallet } from "@solana/wallet-adapter-react";
import type { AnchorWallet } from "@/lib/solana/pmamm";
import { useBurnerWallet } from "./BurnerWalletProvider";

export interface ActiveWallet {
  wallet: AnchorWallet | null;
  kind: "adapter" | "burner" | null;
}

/** Unified signer: a connected Phantom/Solflare wallet takes priority, else the burner. */
export function useActiveWallet(): ActiveWallet {
  const adapter = useAnchorWallet();
  const burner = useBurnerWallet();
  if (adapter) return { wallet: adapter, kind: "adapter" };
  if (burner.wallet) return { wallet: burner.wallet, kind: "burner" };
  return { wallet: null, kind: null };
}
