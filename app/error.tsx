"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button, buttonVariants } from "@/components/ui/button";

/** Any page that fails to load (database or RPC unreachable) lands here, inside the normal layout. */
export default function PageError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  const digest = error instanceof Error && "digest" in error ? String((error as Error & { digest?: string }).digest ?? "") : "";

  return (
    <div className="mx-auto w-full max-w-xl px-4 py-24 text-center">
      <h1 className="font-display text-3xl font-semibold tracking-tight">This page didn&rsquo;t load</h1>
      <p className="mt-3 text-muted-foreground">
        Beckora couldn&rsquo;t reach its database or Solana devnet. It&rsquo;s usually brief. Your funds and positions are on-chain and
        aren&rsquo;t affected.
      </p>
      <div className="mt-8 flex justify-center gap-3">
        <Button onClick={() => retry()} className="px-4">
          Try again
        </Button>
        <Link href="/" className={buttonVariants({ variant: "outline", className: "px-4" })}>
          Home
        </Link>
      </div>
      {digest && <p className="tabular mt-6 font-mono text-xs text-muted-foreground">Error reference {digest}</p>}
    </div>
  );
}
