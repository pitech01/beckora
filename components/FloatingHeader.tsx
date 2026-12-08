"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

const THRESHOLD = 8; // px scrolled before the header flattens

function subscribe(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  return () => window.removeEventListener("scroll", onChange);
}

/**
 * The site header's shell: a square-cornered bar floating below the top edge, which flattens into a full-width bar
 * once the page scrolls. Its outer height never changes, so content below doesn't jump.
 */
export function FloatingHeader({ children }: { children: React.ReactNode }) {
  const scrolled = useSyncExternalStore(
    subscribe,
    () => window.scrollY > THRESHOLD,
    () => false,
  );
  return (
    <header data-scrolled={scrolled || undefined} className="pointer-events-none sticky top-0 z-40 h-[76px] pt-3">
      <div
        className={cn(
          "pointer-events-auto mx-auto border backdrop-blur-xl",
          "transition-[max-width,translate,background-color,border-color,box-shadow] duration-300 ease-out",
          scrolled
            ? "max-w-full -translate-y-3 rounded-none border-x-transparent border-t-transparent border-b-border/70 bg-background/80 shadow-none"
            : "max-w-[min(72rem,calc(100%-1.5rem))] rounded-none border-white/[0.07] bg-card/70 shadow-[0_10px_30px_-10px_rgb(0_0_0/0.6)]",
        )}
      >
        {children}
      </div>
    </header>
  );
}
