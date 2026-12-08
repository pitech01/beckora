"use client";

import { Menu } from "@base-ui/react/menu";
import { Check, Link2, MessageCircle, Send, Share2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { buttonVariants } from "@/components/ui/button";
import type { MarketPhase } from "@/lib/markets";
import { shareLinks } from "@/lib/share";
import { cn } from "@/lib/utils";
import { useMarketStates } from "./useMarketStates";

const noop = () => () => {};
/** This page's address without query or hash; empty during server render. */
function usePageUrl(): string {
  return useSyncExternalStore(
    noop,
    () => `${window.location.origin}${window.location.pathname}`,
    () => "",
  );
}

const itemClass =
  "flex cursor-default items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm outline-none select-none data-[highlighted]:bg-secondary data-[highlighted]:text-foreground";

/** Share menu for a market: copy link, WhatsApp, X, Telegram, with the live odds in the message. */
export function ShareButton({ marketPda, service, phase, windowEnd }: { marketPda: string | null; service: string; phase: MarketPhase; windowEnd: string }) {
  const url = usePageUrl();
  const markets = useMarketStates(marketPda ? [marketPda] : []);
  const yes = marketPda ? (markets.data?.get(marketPda)?.state.price ?? null) : null;
  const links = shareLinks({ service, phase, yes, windowEnd, url });
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success("Link copied");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Copy the address from your browser bar instead.");
    }
  }

  return (
    <Menu.Root>
      <Menu.Trigger className={buttonVariants({ variant: "outline", size: "sm", className: "rounded-none px-3" })}>
        <Share2 aria-hidden />
        Share
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={8} align="end" className="z-50">
          <Menu.Popup
            className={cn(
              "panel w-56 origin-[var(--transform-origin)] p-1.5 text-muted-foreground outline-none",
              "transition-[opacity,scale] duration-150 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
            )}
          >
            <Menu.Item className={itemClass} onClick={() => void copy()} closeOnClick={false}>
              {copied ? <Check className="size-4 text-up" aria-hidden /> : <Link2 className="size-4" aria-hidden />}
              {copied ? "Copied" : "Copy link"}
            </Menu.Item>
            <Menu.LinkItem className={itemClass} href={links.whatsapp} target="_blank" rel="noopener noreferrer">
              <MessageCircle className="size-4" aria-hidden />
              WhatsApp
            </Menu.LinkItem>
            <Menu.LinkItem className={itemClass} href={links.x} target="_blank" rel="noopener noreferrer">
              <span aria-hidden className="inline-flex size-4 items-center justify-center text-[13px] leading-none font-semibold">
                𝕏
              </span>
              X
            </Menu.LinkItem>
            <Menu.LinkItem className={itemClass} href={links.telegram} target="_blank" rel="noopener noreferrer">
              <Send className="size-4" aria-hidden />
              Telegram
            </Menu.LinkItem>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
