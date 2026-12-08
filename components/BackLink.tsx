"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

/** Name of an in-app page, for "Back to …". */
export function pageName(url: string): string | null {
  const { pathname } = new URL(url, "http://x");
  if (pathname === "/") return "home";
  if (pathname === "/markets") return "Markets";
  if (pathname === "/portfolio") return "Portfolio";
  if (pathname === "/admin") return "Admin";
  if (/^\/markets\/[^/]+\/evidence$/.test(pathname)) return "the evidence";
  if (/^\/markets\/[^/]+$/.test(pathname)) return "the market";
  if (/^\/services\/[^/]+$/.test(pathname)) return "the service";
  return null;
}

/** The part of the Navigation API we use (not in this TypeScript's DOM types yet). */
interface NavigationLike extends EventTarget {
  currentEntry: { index: number } | null;
  entries(): { url: string | null }[];
}

function nav(): NavigationLike | undefined {
  return typeof window === "undefined" ? undefined : (window as Window & { navigation?: NavigationLike }).navigation;
}

function subscribe(onChange: () => void) {
  const n = nav();
  // Next.js updates history inside a React insertion effect; re-render after it, not during it.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, 0);
  };
  n?.addEventListener("currententrychange", later);
  return () => {
    clearTimeout(timer);
    n?.removeEventListener("currententrychange", later);
  };
}

/**
 * The previous page in this tab, if it was a Beckora page we can name. The Navigation API only lists
 * same-site entries, so a visitor arriving from WhatsApp or X gets null and sees the fallback.
 */
function previousInApp(): string | null {
  const n = nav();
  const index = n?.currentEntry?.index ?? -1;
  if (!n || index < 1) return null;
  const url = n.entries()[index - 1]?.url;
  return url && pageName(url) ? url : null;
}

/**
 * Back link at the top of a detail page. Goes back to wherever you came from inside the app (keeping that
 * page's tab and scroll position); on a direct visit it links to `fallbackHref` instead.
 */
export function BackLink({ fallbackHref, fallbackLabel, className }: { fallbackHref: string; fallbackLabel: string; className?: string }) {
  const router = useRouter();
  const previous = useSyncExternalStore(subscribe, previousInApp, () => null);
  const label = previous ? `Back to ${pageName(previous)}` : fallbackLabel;

  return (
    <Link
      href={fallbackHref}
      onClick={(e) => {
        if (!previous || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        router.back();
      }}
      className={cn(
        "-ml-2 inline-flex min-h-9 items-center gap-1.5 rounded-none px-2 text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
        "[&_svg]:transition-transform hover:[&_svg]:-translate-x-0.5 motion-reduce:[&_svg]:transition-none",
        className,
      )}
    >
      <ArrowLeft className="size-4" aria-hidden />
      {label}
    </Link>
  );
}
