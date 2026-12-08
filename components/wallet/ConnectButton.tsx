"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { useQuery } from "@tanstack/react-query";
import { Loader2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getConnection } from "@/lib/solana/connection";
import { getBalances } from "@/lib/solana/faucet";
import { formatUsdc, shortAddress } from "@/lib/solana/format";
import { cn } from "@/lib/utils";
import { useBurnerWallet } from "./BurnerWalletProvider";

/**
 * Shows the wallet that will sign trades: a connected Phantom/Solflare, else the demo burner.
 * `bar`: compact, for the nav (the connect/disconnect button only from md up; phones use the menu).
 * `menu`: stacked and full width, for the phone menu.
 */
export function ConnectButton({ layout = "bar" }: { layout?: "bar" | "menu" }) {
  const menu = layout === "menu";
  const adapter = useWallet();
  const { setVisible } = useWalletModal();
  const burner = useBurnerWallet();

  const adapterKey = adapter.publicKey?.toBase58() ?? null;
  const adapterBalance = useQuery({
    queryKey: ["balances", adapterKey],
    queryFn: () => getBalances(getConnection(), adapter.publicKey!),
    enabled: !!adapterKey,
    refetchInterval: 30_000,
  });

  if (adapter.connected && adapterKey) {
    return (
      <div className={menu ? "flex flex-col gap-3" : "flex items-center gap-2"}>
        <WalletPill
          full={menu}
          address={adapterKey}
          title={`${adapter.wallet?.adapter.name ?? "Wallet"} ${adapterKey}`}
          name={`${adapter.wallet?.adapter.name ?? "Wallet"} ${shortAddress(adapterKey)}`}
          balance={
            adapterBalance.data ? (
              <>
                {formatUsdc(adapterBalance.data.usdc)}
                <Unit />
              </>
            ) : (
              "…"
            )
          }
        />
        <Button
          variant="outline"
          size={menu ? "lg" : "sm"}
          className={menu ? "h-11 w-full rounded-xl" : "hidden rounded-none md:inline-flex"}
          onClick={() => void adapter.disconnect()}
        >
          Disconnect
        </Button>
      </div>
    );
  }

  const burnerKey = burner.wallet?.publicKey.toBase58() ?? null;
  return (
    <div className={menu ? "flex flex-col gap-3" : "flex items-center gap-2"}>
      <WalletPill
        full={menu}
        address={burnerKey}
        title="Demo wallet in this browser. Devnet play money only."
        name="Demo wallet"
        balance={
          burner.status === "ready" && burner.balances ? (
            <>
              {formatUsdc(burner.balances.usdc)}
              <Unit />
            </>
          ) : burner.status === "error" ? (
            <span className="text-down">Unavailable</span>
          ) : (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Loader2 className="size-3 animate-spin" aria-hidden />
              {burner.status === "funding" ? "Funding" : "Loading"}
            </span>
          )
        }
      />
      {menu ? (
        <Button size="lg" className="h-11 w-full rounded-xl" onClick={() => setVisible(true)}>
          <Wallet aria-hidden />
          Connect Phantom or Solflare
        </Button>
      ) : (
        <Button
          size="sm"
          className="hidden h-9 rounded-none px-3 md:inline-flex"
          onClick={() => setVisible(true)}
          aria-label="Connect Phantom or Solflare"
        >
          <Wallet aria-hidden />
          Connect
        </Button>
      )}
    </div>
  );
}

/** Address-coloured avatar, wallet name and balance in one pill. */
function WalletPill({
  address,
  title,
  name,
  balance,
  full = false,
}: {
  address: string | null;
  title: string;
  name: string;
  balance: React.ReactNode;
  full?: boolean;
}) {
  if (full) {
    return (
      <div title={title} className="well flex items-center gap-3 p-3">
        <Avatar address={address} className="size-10" />
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{name}</p>
          <p className="tabular mt-0.5 font-mono text-lg [&_.sr-only]:not-sr-only">{balance}</p>
        </div>
      </div>
    );
  }
  return (
    <div title={title} className="flex h-9 items-center gap-2 rounded-none border border-border bg-card/80 py-1 pr-3 pl-1 whitespace-nowrap">
      <Avatar address={address} />
      <div className="leading-none">
        <p className="hidden text-[11px] text-muted-foreground lg:block">{name}</p>
        <p className="tabular font-mono text-[13px] lg:mt-1">{balance}</p>
      </div>
    </div>
  );
}

/** A solid colour derived from the address, so each wallet gets a stable, recognisable dot. */
function Avatar({ address, className }: { address: string | null; className?: string }) {
  let h = 0;
  for (const c of address ?? "") h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden
      className={cn("size-7 shrink-0 rounded-full border border-white/10", className)}
      style={{ backgroundColor: address ? `oklch(0.7 0.15 ${h % 360})` : "var(--muted)" }}
    />
  );
}

/** " mUSDC" after a balance: read by screen readers everywhere, shown from the lg breakpoint up. */
function Unit() {
  return <span className="sr-only lg:not-sr-only"> mUSDC</span>;
}
