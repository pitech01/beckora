import Link from "next/link";
import { Suspense } from "react";
import { FloatingHeader } from "@/components/FloatingHeader";
import { LiveDot } from "@/components/LiveDot";
import { MobileMenu, MobileMenuFallback } from "@/components/MobileMenu";
import { LinkList, NavLinks } from "@/components/NavLinks";
import { ConnectButton } from "@/components/wallet/ConnectButton";

export function Nav() {
  return (
    <FloatingHeader>
      <nav aria-label="Main" className="relative mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 md:gap-6">
        <Brand />
        {/* Links: after the logo on tablets, centred on wide screens; phones use the menu. */}
        <div className="hidden md:block lg:absolute lg:left-1/2 lg:-translate-x-1/2">
          <Suspense fallback={<LinkList />}>
            <NavLinks />
          </Suspense>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span
            className="hidden h-9 items-center gap-2 rounded-none border border-border bg-card/80 px-3 font-mono text-xs text-muted-foreground xl:inline-flex"
            title="Beckora runs on Solana devnet. Tokens have no real value."
          >
            <LiveDot className="text-up" />
            Solana devnet
          </span>
          <ConnectButton />
          <div className="md:hidden">
            <Suspense fallback={<MobileMenuFallback />}>
              <MobileMenu brand={<Brand />} />
            </Suspense>
          </div>
        </div>
      </nav>
    </FloatingHeader>
  );
}

export function Brand() {
  return (
    <Link
      href="/"
      className="flex shrink-0 items-center gap-2.5 rounded-md font-display text-[15px] font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Logo />
      Beckora
    </Link>
  );
}

/** A heartbeat trace that drops out: the product in one mark. */
function Logo() {
  return (
    <span aria-hidden className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-card">
      <svg viewBox="0 0 24 24" className="size-5">
        <path d="M2 13h5l2-5 3 10 2-6h2" fill="none" stroke="var(--up)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M18 12h4" fill="none" stroke="var(--down)" strokeWidth="2" strokeLinecap="round" strokeDasharray="1.5 2.5" />
      </svg>
    </span>
  );
}
