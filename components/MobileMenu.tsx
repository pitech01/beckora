"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Menu, X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LiveDot } from "@/components/LiveDot";
import { MenuLinks } from "@/components/NavLinks";
import { ConnectButton } from "@/components/wallet/ConnectButton";
import { cn } from "@/lib/utils";

const triggerClass =
  "inline-flex size-9 items-center justify-center rounded-none border border-border bg-card/80 text-foreground transition-colors hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring";

/** Phone navigation: a full-screen sheet with the links, the wallet and the network. Render inside <Suspense>. */
export function MobileMenu({ brand }: { brand: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [openedAt, setOpenedAt] = useState(path);
  // Close when the route changes (back button, a link elsewhere on the page).
  if (open && openedAt !== path) {
    setOpen(false);
    setOpenedAt(path);
  }

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setOpenedAt(path);
      }}
    >
      <Dialog.Trigger className={triggerClass} aria-label="Open menu">
        <Menu className="size-4" aria-hidden />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Popup
          className={cn(
            "fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background outline-none",
            "transition-[opacity,translate] duration-200 ease-out data-[ending-style]:-translate-y-2 data-[ending-style]:opacity-0 data-[starting-style]:-translate-y-2 data-[starting-style]:opacity-0",
          )}
        >
          <div className="flex h-16 shrink-0 items-center justify-between border-b border-border/70 px-4">
            {brand}
            <Dialog.Close className={triggerClass} aria-label="Close menu">
              <X className="size-4" aria-hidden />
            </Dialog.Close>
          </div>
          <Dialog.Title className="sr-only">Menu</Dialog.Title>
          <nav aria-label="Pages" className="px-3 pt-6">
            <MenuLinks path={path} onNavigate={() => setOpen(false)} />
          </nav>
          <section aria-label="Wallet" className="mt-8 px-4">
            <p className="mb-3 text-sm text-muted-foreground">Wallet</p>
            <ConnectButton layout="menu" />
          </section>
          <p className="mt-auto flex items-center gap-2 px-4 pt-10 pb-8 font-mono text-xs text-muted-foreground">
            <LiveDot className="text-up" />
            Solana devnet. Tokens have no real value.
          </p>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Static stand-in while the URL streams in (same size, so nothing shifts). */
export function MobileMenuFallback() {
  return (
    <span className={triggerClass} aria-hidden>
      <Menu className="size-4" />
    </span>
  );
}
