import { ArrowRight, ArrowUpRight, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Countdown } from "@/components/market/Countdown";
import { MarketCard } from "@/components/market/MarketCard";
import { PhaseBadge } from "@/components/market/PhaseBadge";
import { YesPct } from "@/components/market/YesPct";
import { Particles } from "@/components/home/Particles";
import { HealthGrid } from "@/components/service/HealthGrid";
import { buttonVariants } from "@/components/ui/button";
import { healthOverview, listMarkets } from "@/lib/db/queries";
import { formatUtc, marketPhase } from "@/lib/markets";
import { shortAddress } from "@/lib/solana/format";

const STEPS = [
  {
    title: "Monitor",
    body: "Beckora probes each provider every minute from independent locations and reads its official status page.",
  },
  {
    title: "Trade",
    body: "Buy YES to hedge an outage you depend on, or NO if you expect the service to stay up. The price is the crowd's odds of downtime.",
  },
  {
    title: "Settle with evidence",
    body: "When the window closes, the published rule is applied to the evidence. Its hash is written to Solana, and winning tokens redeem for 1 mUSDC.",
  },
];

export default function Home() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-20">
      <section className="relative isolate grid items-center gap-10 pt-14 pb-16 md:pt-20 md:pb-24 lg:grid-cols-[1fr_1fr] lg:gap-12">
        <Particles className="pointer-events-none absolute inset-y-0 left-1/2 -z-10 h-full w-screen -translate-x-1/2 [mask-image:radial-gradient(ellipse_85%_80%_at_50%_45%,black_45%,transparent_90%)]" />
        <div data-particles-quiet>
          <h1 className="rise font-display text-5xl leading-[1.02] font-semibold tracking-tight md:text-7xl">Hedge downtime.</h1>
          <p className="rise mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground" style={delay(90)}>
            Prediction markets on infrastructure outages. Price the odds that Cloudflare, GitHub or your payment provider
            goes down, and settle on evidence anyone can verify on Solana.
          </p>
          <div className="rise mt-9 flex flex-wrap items-center gap-x-6 gap-y-3" style={delay(180)}>
            <Link href="/markets" className={buttonVariants({ size: "lg", className: "h-12 rounded-xl px-6 text-[15px]" })}>
              Browse markets
            </Link>
            <Link href="#how" className="group inline-flex items-center gap-1.5 text-[15px] font-medium hover:text-foreground">
              How settlement works
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </div>
        </div>
        <div className="rise" style={delay(280)}>
          <Suspense fallback={<div aria-busy className="panel h-96 animate-pulse" />}>
            <Featured />
          </Suspense>
        </div>
      </section>

      <section aria-labelledby="live-heading">
        <Suspense fallback={<GridSkeleton />}>
          <LiveHealth />
        </Suspense>
      </section>

      <section id="how" aria-labelledby="how-heading" className="scroll-mt-20 pt-20">
        <h2 id="how-heading" className="font-display text-2xl font-semibold tracking-tight">
          How it works
        </h2>
        <ol className="relative mt-8 grid gap-4 md:grid-cols-3">
          <span aria-hidden className="absolute top-5 right-[16%] left-[16%] hidden h-px bg-border md:block" />
          {STEPS.map((s, i) => (
            <li key={s.title} className="panel relative p-5">
              <span className="tabular relative inline-flex size-10 items-center justify-center rounded-none border border-border bg-background font-display text-sm font-semibold md:-mt-10">
                {i + 1}
              </span>
              <h3 className="mt-3 font-medium">{s.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="markets-heading" className="pt-20">
        <h2 id="markets-heading" className="font-display text-2xl font-semibold tracking-tight">
          Open markets
        </h2>
        <Suspense fallback={<p className="mt-6 text-sm text-muted-foreground">Loading markets…</p>}>
          <OpenMarkets />
        </Suspense>
      </section>
    </div>
  );
}

/** Stagger for the hero's entrance. */
function delay(ms: number): React.CSSProperties {
  return { "--delay": `${ms}ms` } as React.CSSProperties;
}

/** The hero's right side: the open market closing soonest, else the latest verified resolution. */
async function Featured() {
  await connection();
  const markets = await listMarkets();
  const open = markets
    .filter((m) => marketPhase(m) === "open" && m.market_pda)
    .sort((a, b) => a.window_end.localeCompare(b.window_end));
  const m = open[0];

  if (m) {
    const others = open.filter((x) => x.id !== m.id && x.market_pda).slice(0, 3);
    const batch = [m, ...others].map((x) => x.market_pda!);
    return (
      <div className="panel p-6 md:p-8">
        <div className="flex items-center gap-3">
          <PhaseBadge phase="open" />
          <span className="font-mono text-sm text-muted-foreground">#{m.service.slug}</span>
          <Link href={`/markets/${m.id}`} aria-label="Open this market" className="ml-auto rounded-md p-1 text-muted-foreground hover:text-foreground">
            <ArrowUpRight className="size-5" aria-hidden />
          </Link>
        </div>
        <h2 className="mt-5 font-display text-2xl leading-snug font-medium text-balance md:text-[1.7rem]">{m.question}</h2>

        <dl className="mt-7 grid grid-cols-3 gap-3 sm:gap-4">
          <div>
            <dt className="text-xs text-muted-foreground sm:text-sm">Chance of YES</dt>
            <dd className="mt-1 text-2xl text-yes sm:text-3xl md:text-4xl">
              <YesPct pda={m.market_pda!} batch={batch} />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground sm:text-sm">Closes in</dt>
            <dd className="tabular mt-1 font-mono text-2xl whitespace-nowrap sm:text-3xl md:text-4xl">
              <Countdown to={m.window_end} compact />
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground sm:text-sm">Open markets</dt>
            <dd className="tabular mt-1 font-mono text-2xl sm:text-3xl md:text-4xl">{String(open.length).padStart(2, "0")}</dd>
          </div>
        </dl>

        {others.length > 0 && (
          <div className="well mt-7 p-4">
            <p className="text-sm text-muted-foreground">Also open</p>
            <ol className="mt-2">
              {others.map((o, i) => (
                <li key={o.id}>
                  <Link href={`/markets/${o.id}`} className="-mx-2 flex items-center gap-4 rounded-lg px-2 py-2.5 text-sm hover:bg-white/[0.03]">
                    <span className="tabular font-mono text-muted-foreground">{String(i + 1).padStart(2, "0")}</span>
                    <span className="min-w-0 flex-1 truncate">{o.service.name}</span>
                    <YesPct pda={o.market_pda!} batch={batch} className="text-yes" />
                  </Link>
                </li>
              ))}
            </ol>
          </div>
        )}

        <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link
            href={`/markets/${m.id}`}
            className="inline-flex h-10 items-center rounded-lg bg-white px-5 text-sm font-medium text-black transition-colors hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Trade
          </Link>
          <Link href="/markets" className="group inline-flex items-center gap-1.5 text-sm font-medium">
            All markets <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </div>
      </div>
    );
  }

  const last = markets
    .filter((x) => x.status === "resolved_yes" || x.status === "resolved_no")
    .sort((a, b) => (b.resolved_at ?? "").localeCompare(a.resolved_at ?? ""))[0];
  if (!last) {
    return (
      <div className="panel p-6 text-sm text-muted-foreground md:p-7">
        No markets yet. The monitors below are already running, and markets open here as soon as they are created.
      </div>
    );
  }
  const yes = last.status === "resolved_yes";
  return (
    <div className="panel relative overflow-hidden p-6 md:p-7">
      <p className="relative flex items-center gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="size-4 text-up" aria-hidden /> Latest settlement
      </p>
      <p className="relative mt-4 font-display text-xl leading-snug font-medium text-balance">{last.question}</p>
      <p className={`relative mt-4 font-display text-3xl font-semibold ${yes ? "text-yes" : "text-no"}`}>{yes ? "YES, it went down" : "NO, it stayed up"}</p>
      <p className="relative mt-1 text-sm text-muted-foreground">Resolved {formatUtc(last.resolved_at ?? last.window_end)}</p>
      {last.evidence_hash && (
        <p className="tabular relative mt-5 truncate rounded-lg border border-border bg-background/60 px-3 py-2 font-mono text-xs text-muted-foreground">
          Evidence hash {shortAddress(last.evidence_hash, 10)}
        </p>
      )}
      <div className="relative mt-5 flex flex-wrap gap-3 text-sm">
        <Link href={`/markets/${last.id}/evidence`} className="inline-flex items-center gap-1 font-medium hover:underline">
          Verify the evidence <ArrowUpRight className="size-4" aria-hidden />
        </Link>
      </div>
    </div>
  );
}

async function LiveHealth() {
  await connection();
  const [rows, markets] = await Promise.all([healthOverview(), listMarkets()]);
  const open = markets.filter((m) => marketPhase(m) === "open");
  const regions = [...new Set(rows.flatMap((r) => r.regions))];
  const newest = rows.map((r) => r.lastCheckedAt).filter(Boolean).sort().at(-1);
  return (
    <>
      <AutoRefresh everyMs={60_000} />
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="live-heading" className="text-lg font-medium">
          Live from {regions.length > 0 ? regions.join(" and ") : "no probe locations yet"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {newest ? `Last check ${new Date(newest).toISOString().slice(11, 19)} UTC, refreshes every minute` : "Waiting for the first checks"}
        </p>
      </div>
      <HealthGrid rows={rows} openMarkets={open} />
    </>
  );
}

async function OpenMarkets() {
  await connection();
  const open = (await listMarkets()).filter((m) => marketPhase(m) === "open");
  if (open.length === 0) {
    return (
      <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted-foreground">
        No markets are open right now. Every service above is still monitored live, and new outage markets open here as
        soon as they are created.
      </p>
    );
  }
  const batch = open.flatMap((m) => (m.market_pda ? [m.market_pda] : []));
  return (
    <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {open.map((m) => (
        <MarketCard key={m.id} market={m} batch={batch} />
      ))}
    </div>
  );
}

function GridSkeleton() {
  return (
    <div aria-busy className="panel overflow-hidden">
      <p className="sr-only">Loading live status…</p>
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-border px-4 py-4 last:border-0">
          <span className="h-4 w-28 animate-pulse rounded-none bg-muted" />
          <span className="h-7 flex-1 animate-pulse rounded-none bg-muted" />
        </div>
      ))}
    </div>
  );
}
