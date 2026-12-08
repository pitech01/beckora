/** Share text and links for a market (Share button, preview card). Pure, so it's unit-tested. */
import { formatUtc, type MarketPhase } from "@/lib/markets";

export interface ShareInput {
  service: string;
  phase: MarketPhase;
  /** Live YES probability 0..1, if known. */
  yes: number | null;
  windowEnd: string;
  url: string;
}

/** Public link to a market on the canonical app URL (NEXT_PUBLIC_APP_URL). */
export function marketUrl(appUrl: string, marketId: string): string {
  return `${appUrl.replace(/\/+$/, "")}/markets/${encodeURIComponent(marketId)}`;
}

/** "before 2027" for a window ending at a new year (on-chain end can be a second early), else "by Dec 8, 14:00 UTC". */
export function deadlinePhrase(windowEnd: string): string {
  const end = new Date(Date.parse(windowEnd) + 60_000);
  if (end.getUTCMonth() === 0 && end.getUTCDate() === 1 && end.getUTCHours() === 0) return `before ${end.getUTCFullYear()}`;
  return `by ${formatUtc(windowEnd)}`;
}

/** The message without the link; each channel adds the link its own way. */
export function shareMessage({ service, phase, yes, windowEnd }: Omit<ShareInput, "url">): string {
  if (phase === "resolved_yes") return `${service} went down: the market resolved YES on Beckora, with the evidence on Solana 👇`;
  if (phase === "resolved_no") return `${service} stayed up: the market resolved NO on Beckora, with the evidence on Solana 👇`;
  if (phase === "open" && yes !== null) {
    return `${Math.round(yes * 100)}% chance ${service} goes down ${deadlinePhrase(windowEnd)}. Trade it on Beckora 👇`;
  }
  return `Will ${service} go down ${deadlinePhrase(windowEnd)}? See the market on Beckora 👇`;
}

export function shareLinks(input: ShareInput): { text: string; whatsapp: string; x: string; telegram: string } {
  const message = shareMessage(input);
  const text = `${message} ${input.url}`;
  const enc = encodeURIComponent;
  return {
    text,
    whatsapp: `https://wa.me/?text=${enc(text)}`,
    x: `https://x.com/intent/post?text=${enc(text)}`,
    telegram: `https://t.me/share/url?url=${enc(input.url)}&text=${enc(message)}`,
  };
}
