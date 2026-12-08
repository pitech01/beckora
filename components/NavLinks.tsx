"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export const NAV_LINKS = [
  { href: "/markets", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
];

export function isActive(path: string, href: string): boolean {
  return path === href || path.startsWith(`${href}/`);
}

/** Nav links with the current section highlighted. Render inside <Suspense> (reads the URL). */
export function NavLinks() {
  const path = usePathname();
  return <LinkList active={(href) => isActive(path, href)} />;
}

/** The same links without a highlight: the prerendered fallback while the URL streams in. */
export function LinkList({ active = () => false }: { active?: (href: string) => boolean }) {
  return (
    <ul className="flex items-center gap-1 text-sm">
      {NAV_LINKS.map((l) => {
        const on = active(l.href);
        return (
          <li key={l.href}>
            <Link
              href={l.href}
              aria-current={on ? "page" : undefined}
              className={cn(
                "rounded-none px-3.5 py-2 text-muted-foreground transition-colors hover:bg-white/[0.04] hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
                on && "bg-secondary text-foreground hover:bg-secondary",
              )}
            >
              {l.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Big stacked links for the phone menu. */
export function MenuLinks({ path, onNavigate }: { path: string; onNavigate: () => void }) {
  return (
    <ul className="space-y-1">
      {NAV_LINKS.map((l) => {
        const on = isActive(path, l.href);
        return (
          <li key={l.href}>
            <Link
              href={l.href}
              onClick={onNavigate}
              aria-current={on ? "page" : undefined}
              className={cn(
                "group flex items-center justify-between rounded-xl px-4 py-3.5 font-display text-2xl font-semibold tracking-tight transition-colors hover:bg-white/[0.04] focus-visible:outline-2 focus-visible:outline-ring",
                on ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {l.label}
              <ArrowRight className="size-5 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
