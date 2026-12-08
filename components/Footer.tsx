import { ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LiveDot } from "@/components/LiveDot";
import { Brand } from "@/components/nav";
import { listServices } from "@/lib/db/queries";
import { cn } from "@/lib/utils";
import { DEVNET_PROGRAM_ID, DEVNET_USDC_MINT, explorerAddressUrl } from "@/lib/solana/constants";

const PRODUCT = [
  { href: "/markets", label: "Markets" },
  { href: "/portfolio", label: "Portfolio" },
  { href: "/#how", label: "How it works" },
  { href: "/#live-heading", label: "Live status" },
];

const ONCHAIN = [
  { href: explorerAddressUrl(DEVNET_PROGRAM_ID), label: "pm-AMM program" },
  { href: explorerAddressUrl(DEVNET_USDC_MINT), label: "mUSDC token" },
  { href: "https://predict-pm-amm.dev", label: "pm-AMM docs" },
];

const linkClass = "text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring";

export function Footer() {
  return (
    <footer className="mt-24 border-t border-border">
      <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-x-6 gap-y-10 px-4 py-14 lg:grid-cols-[1.4fr_0.8fr_1.6fr_0.9fr]">
        <div className="col-span-2 max-w-xs lg:col-span-1">
          <Brand />
          <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
            Prediction markets on infrastructure outages, settled on evidence anyone can verify.
          </p>
          <p className="mt-5 inline-flex h-9 items-center gap-2 border border-border bg-card/80 px-3 font-mono text-xs text-muted-foreground">
            <LiveDot className="text-up" />
            Solana devnet
          </p>
        </div>

        <Column title="Product">
          {PRODUCT.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className={linkClass}>
                {l.label}
              </Link>
            </li>
          ))}
        </Column>

        <Column title="Monitored services" className="order-last col-span-2 lg:order-none lg:col-span-1" listClassName="grid grid-cols-2 gap-x-6 space-y-0 gap-y-2.5">
          <Suspense fallback={<li className="text-sm text-muted-foreground">Loading…</li>}>
            <ServiceLinks />
          </Suspense>
        </Column>

        <Column title="On Solana">
          {ONCHAIN.map((l) => (
            <li key={l.href}>
              <a href={l.href} target="_blank" rel="noopener noreferrer" className={`group inline-flex items-center gap-1 ${linkClass}`}>
                {l.label}
                <ArrowUpRight className="size-3.5 opacity-60 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          ))}
        </Column>
      </div>

      <div className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-6 font-mono text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Beckora</p>
          <p>Devnet only. Tokens have no real value. Not financial advice.</p>
        </div>
      </div>
    </footer>
  );
}

function Column({
  title,
  children,
  className,
  listClassName,
}: {
  title: string;
  children: React.ReactNode;
  className?: string;
  listClassName?: string;
}) {
  const id = `footer-${title.toLowerCase().replace(/\s+/g, "-")}`;
  return (
    <nav aria-labelledby={id} className={className}>
      <h2 id={id} className="text-sm font-medium">
        {title}
      </h2>
      <ul className={cn("mt-4 space-y-2.5", listClassName)}>{children}</ul>
    </nav>
  );
}

async function ServiceLinks() {
  await connection();
  const services = (await listServices().catch(() => [])).filter((s) => !s.is_demo);
  if (services.length === 0) return <li className="text-sm text-muted-foreground">Status unavailable right now</li>;
  return (
    <>
      {services.map((s) => (
        <li key={s.slug}>
          <Link href={`/services/${s.slug}`} className={linkClass}>
            {s.name}
          </Link>
        </li>
      ))}
    </>
  );
}
