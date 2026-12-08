"use client";

import "@/lib/polyfills";
import { Keypair } from "@solana/web3.js";
import { useQueryClient } from "@tanstack/react-query";
import bs58 from "bs58";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { getConnection } from "@/lib/solana/connection";
import { getBalances, type Balances } from "@/lib/solana/faucet";
import { keypairWallet } from "@/lib/solana/keypairWallet";
import type { AnchorWallet } from "@/lib/solana/pmamm";

const STORAGE_KEY = "beckora:burner";
const LOW = { sol: 0.003, usdc: 10 };

export type BurnerStatus = "loading" | "funding" | "ready" | "error";

interface BurnerContextValue {
  wallet: AnchorWallet | null;
  balances: Balances | null;
  status: BurnerStatus;
  error: string | null;
  refresh: () => Promise<void>;
  reset: () => void;
}

const BurnerContext = createContext<BurnerContextValue | null>(null);

// The burner secret lives in localStorage, an external store read with useSyncExternalStore.
let secret: string | null = null;
const listeners = new Set<() => void>();

function readOrCreateSecret(): string {
  if (secret) return secret;
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored && bs58.decode(stored).length === 64) return (secret = stored);
  } catch {
    // corrupted or blocked storage: fall through to a fresh key
  }
  secret = bs58.encode(Keypair.generate().secretKey);
  try {
    window.localStorage.setItem(STORAGE_KEY, secret);
  } catch {
    // private mode: the wallet lives for this tab only
  }
  return secret;
}

function discardSecret(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  secret = null;
  listeners.forEach((l) => l());
}

const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => listeners.delete(cb);
};
const getServerSnapshot = () => null;

async function requestFunding(pubkey: string): Promise<string | null> {
  const res = await fetch("/api/faucet", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ pubkey }),
  });
  if (res.ok) return null;
  const body = (await res.json().catch(() => ({}))) as { error?: string };
  return body.error ?? `Faucet error (HTTP ${res.status})`;
}

/** Devnet-only demo wallet: keypair in localStorage, funded with play money on first load. */
export function BurnerWalletProvider({ children }: { children: ReactNode }) {
  const storedSecret = useSyncExternalStore(subscribe, readOrCreateSecret, getServerSnapshot);
  const keypair = useMemo(
    () => (storedSecret ? Keypair.fromSecretKey(bs58.decode(storedSecret)) : null),
    [storedSecret],
  );
  const [balances, setBalances] = useState<Balances | null>(null);
  const [status, setStatus] = useState<BurnerStatus>("loading");
  const [error, setError] = useState<string | null>(null);

  const queryClient = useQueryClient();
  /** Keep the shared ["balances", address] cache (trade ticket, portfolio) in step with the wallet's own copy. */
  const publish = useCallback(
    (b: Balances) => {
      setBalances(b);
      if (keypair) queryClient.setQueryData(["balances", keypair.publicKey.toBase58()], b);
    },
    [keypair, queryClient],
  );

  const refresh = useCallback(async () => {
    if (!keypair) return;
    publish(await getBalances(getConnection(), keypair.publicKey));
  }, [keypair, publish]);

  useEffect(() => {
    if (!keypair) return;
    let cancelled = false;
    (async () => {
      try {
        const connection = getConnection();
        let current = await getBalances(connection, keypair.publicKey);
        if (current.sol < LOW.sol || current.usdc < LOW.usdc) {
          if (!cancelled) setStatus("funding");
          const fundError = await requestFunding(keypair.publicKey.toBase58());
          current = await getBalances(connection, keypair.publicKey);
          if (fundError && current.usdc < LOW.usdc && !cancelled) setError(fundError);
        }
        if (cancelled) return;
        publish(current);
        setStatus("ready");
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not set up the demo wallet");
        setStatus("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [keypair, publish]);

  const reset = useCallback(() => {
    setBalances(null);
    setError(null);
    setStatus("loading");
    discardSecret();
  }, []);

  const value = useMemo<BurnerContextValue>(
    () => ({ wallet: keypair ? keypairWallet(keypair) : null, balances, status, error, refresh, reset }),
    [keypair, balances, status, error, refresh, reset],
  );

  return <BurnerContext.Provider value={value}>{children}</BurnerContext.Provider>;
}

export function useBurnerWallet(): BurnerContextValue {
  const ctx = useContext(BurnerContext);
  if (!ctx) throw new Error("useBurnerWallet must be used inside BurnerWalletProvider");
  return ctx;
}
