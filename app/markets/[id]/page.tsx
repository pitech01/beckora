import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/BackLink";
import { Clock, ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Countdown } from "@/components/market/Countdown";
import { LiveOdds } from "@/components/market/LiveOdds";
import { PhaseBadge } from "@/components/market/PhaseBadge";
import { ServiceMark } from "@/components/service/ServiceMark";
import { RuleBox } from "@/components/market/RuleBox";
import { ShareButton } from "@/components/market/ShareButton";
import { TradeTicket } from "@/components/market/TradeTicket";
import { LatencyChart } from "@/components/service/LatencyChart";
import { UptimeBar } from "@/components/service/UptimeBar";
import { PayoutPanel } from "@/components/market/PayoutPanel";
import { activeProbeRegions, getMarket, getMarketOpening, incidentsInWindow, windowSeries } from "@/lib/db/queries";
import { effectiveMinRegions, singleRegionFallbackEnabled } from "@/lib/monitoring/regions";
import { openingLabel } from "@/lib/opening";
import { deadlinePhrase } from "@/lib/share";
import { formatUtc, marketPhase, windowFrame } from "@/lib/markets";
import type { Evidence } from "@/lib/resolution/evaluate";
import { explorerAddressUrl, explorerTxUrl } from "@/lib/solana/constants";
import { formatPct, shortAddress } from "@/lib/solana/format";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/markets/[id]">): Promise<Metadata> {
  const market = await getMarket((await params).id);
  if (!market) return { title: "Market not found · Beckora" };
  const description = `Trade the odds that ${market.service.name} goes down ${deadlinePhrase(market.window_end)}. Settled on Solana devnet with public evidence.`;
  return {
    title: `${market.question} · Beckora`,
    description,
    // The image itself comes from opengraph-image.tsx / twitter-image.tsx in this folder.
    openGraph: { title: market.question, description, type: "website", siteName: "Beckora" },
    twitter: { card: "summary_large_image", title: market.question, description },
  };
}

export default function MarketPage({ params }: PageProps<"/markets/[id]">) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-8 pb-20">
      <BackLink fallbackHref="/markets" fallbackLabel="All markets" />
      <Suspense fallback={<p className="mt-6 text-muted-foreground">Loading market…</p>}>
        <MarketView params={params} />
      </Suspense>
    </div>
  );
}

async function MarketView({ params }: Pick<PageProps<"/markets/[id]">, "params">) {
  await connection();
  const { id } = await params;
  const market = await getMarket(id);
  if (!market) notFound();

  const phase = marketPhase(market);
  const resolved = phase === "resolved_yes" || phase === "resolved_no";
  const { started, hours, buckets } = windowFrame(market);

  const [series, incidents, opening, activeRegions] = await Promise.all([
    started ? windowSeries(market.service_id, market.window_start, market.window_end, buckets) : Promise.resolve([]),
    incidentsInWindow(market.service_id, market.window_start, market.window_end),
    getMarketOpening(market.id),
    activeProbeRegions(),
  ]);
  const minImpact = market.rule.statusPage?.minImpact;
  // Until resolved, show the probe threshold that would apply right now (production: 1 while only one location reports).
  const appliedMinRegions =
    market.rule.probes && !resolved
      ? effectiveMinRegions(market.rule.probes.minRegions, activeRegions.length, singleRegionFallbackEnabled())
      : undefined;

  return (
    <>
      <AutoRefresh everyMs={60_000} />
      <header className="mt-5">
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <ServiceMark name={market.service.name} />
          <Link href={`/services/${market.service.slug}`} className="hover:text-foreground hover:underline">
            {market.service.name}
          </Link>
          <PhaseBadge phase={phase} />
          <div className="ml-auto">
            <ShareButton marketId={market.id} marketPda={market.market_pda} service={market.service.name} phase={phase} windowEnd={market.window_end} />
          </div>
        </div>
        <h1 className="mt-4 max-w-3xl font-display text-2xl leading-tight font-semibold tracking-tight text-balance md:text-[2.15rem]">
          {market.question}
        </h1>
        <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
          <span>
            Window {formatUtc(market.window_start)} to {formatUtc(market.window_end)}
          </span>
          {phase === "open" && (
            <span className="inline-flex items-center gap-1 rounded-none border border-border bg-card/70 px-2 py-0.5 text-xs text-foreground">
              <Clock className="size-3" aria-hidden /> Closes in <Countdown to={market.window_end} />
            </span>
          )}
        </p>
      </header>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div className="min-w-0 space-y-8">
          {market.market_pda && (
            <div>
              <LiveOdds pda={market.market_pda} />
              {opening && (
                <p className="mt-2 px-1 text-xs leading-relaxed text-muted-foreground">
                  {openingLabel(opening, (iso) => formatUtc(iso).replace(/, \d\d:\d\d UTC$/, `, ${new Date(iso).getUTCFullYear()}`))}
                </p>
              )}
            </div>
          )}

          <section aria-labelledby="uptime-heading">
            <h2 id="uptime-heading" className="text-lg font-medium">
              {market.service.name} during the window
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {activeRegions.length === 0
                ? "No probe location has reported in the last 10 minutes."
                : `${activeRegions.length} probe location${activeRegions.length === 1 ? "" : "s"} active in the last 10 minutes: ${activeRegions.join(", ")}.`}
            </p>
            {!started ? (
              <p className="mt-2 text-sm text-muted-foreground">The window has not started yet.</p>
            ) : series.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">No checks recorded in the window yet.</p>
            ) : (
              <div className="mt-3 space-y-4">
                {series.map((s) => (
                  <div key={s.region}>
                    <div className="mb-1.5 flex justify-between text-sm">
                      <span>{s.region}</span>
                      <span className="tabular font-mono text-muted-foreground">
                        {s.uptime !== null ? `${formatPct(s.uptime, 2)} up` : "No data"}
                      </span>
                    </div>
                    <UptimeBar cells={s.cells} label={`${market.service.name} from ${s.region} during the window`} />
                  </div>
                ))}
                <div className="panel p-3">
                  <LatencyChart series={series} hours={hours} />
                </div>
              </div>
            )}
          </section>

          <RuleBox
            rule={market.rule}
            provider={market.service.name}
            windowStart={market.window_start}
            windowEnd={market.window_end}
            appliedMinRegions={appliedMinRegions}
          />

          <section aria-labelledby="incidents-heading">
            <h2 id="incidents-heading" className="text-lg font-medium">
              Status page incidents in the window
            </h2>
            {!market.rule.statusPage ? (
              <p className="mt-2 text-sm text-muted-foreground">This market resolves from Beckora probes only.</p>
            ) : incidents.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">None reported so far.</p>
            ) : (
              <ul className="mt-3 divide-y divide-border panel overflow-hidden">
                {incidents.map((i) => {
                  const counts = minImpact ? rank(i.impact) >= rank(minImpact) : false;
                  return (
                    <li key={i.id} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:justify-between sm:gap-4">
                      <div className="min-w-0">
                        {i.url ? (
                          <a href={i.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">
                            {i.name}
                          </a>
                        ) : (
                          <span className="font-medium">{i.name}</span>
                        )}
                        <p className="text-xs text-muted-foreground">
                          {i.started_at ? formatUtc(i.started_at) : "Start unknown"}, {i.impact ?? "none"} impact
                        </p>
                      </div>
                      <span className={cn("shrink-0 text-sm", counts ? "text-yes" : "text-muted-foreground")}>
                        {counts ? "Meets the rule" : `Below ${minImpact}`}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        {/* Resolved: on phones the outcome and payout come first, before the chart and rule. */}
        <aside className={cn("space-y-4 lg:sticky lg:top-20 lg:self-start", resolved && "order-first lg:order-none")}>
          {market.market_pda && phase === "open" ? (
            <TradeTicket marketPda={market.market_pda} />
          ) : resolved && market.resolved_outcome ? (
            <>
              <ResolutionSummary
                id={market.id}
                outcome={market.resolved_outcome}
                reasons={(market.evidence as Evidence | null)?.reasons ?? []}
                resolvedAt={market.resolved_at}
              />
              {market.market_pda && <PayoutPanel marketPda={market.market_pda} outcome={market.resolved_outcome} />}
            </>
          ) : (
            <p className="panel p-4 text-sm text-muted-foreground">
              {phase === "failed"
                ? "Automatic resolution hit a problem and is waiting for an admin review."
                : "Trading has closed. The rule is being applied to the evidence; the outcome appears here shortly."}
            </p>
          )}
          {market.market_pda && (
            <dl className="space-y-1 panel p-4 text-xs">
              <OnChain label="Market account" href={explorerAddressUrl(market.market_pda)} value={market.market_pda} />
              {market.created_tx && (
                <OnChain label="Created in" href={explorerTxUrl(market.created_tx)} value={market.created_tx} />
              )}
              {market.resolve_tx && market.resolve_tx !== "already-resolved" && (
                <OnChain label="Resolved in" href={explorerTxUrl(market.resolve_tx)} value={market.resolve_tx} />
              )}
              {market.memo_tx && <OnChain label="Evidence memo" href={explorerTxUrl(market.memo_tx)} value={market.memo_tx} />}
            </dl>
          )}
        </aside>
      </div>
    </>
  );
}

function ResolutionSummary({
  id,
  outcome,
  reasons,
  resolvedAt,
}: {
  id: string;
  outcome: "YES" | "NO";
  reasons: string[];
  resolvedAt: string | null;
}) {
  return (
    <section aria-labelledby="resolution-heading" className="panel p-4 text-sm">
      <h2 id="resolution-heading" className="text-muted-foreground">
        Resolved{resolvedAt ? ` ${formatUtc(resolvedAt)}` : ""}
      </h2>
      <p className={cn("mt-2 font-display text-2xl font-semibold tracking-tight", outcome === "YES" ? "text-yes" : "text-no")}>
        {outcome === "YES" ? "YES, it went down" : "NO, it stayed up"}
      </p>
      <p className="mt-2 text-muted-foreground">
        {reasons.length > 0 ? reasons.join("; ") + "." : "No condition in the rule was met during the window."}
      </p>
      <Link href={`/markets/${id}/evidence`} className="mt-3 inline-block font-medium underline-offset-4 hover:underline">
        See the evidence and verify it
      </Link>
    </section>
  );
}

const IMPACT_RANK: Record<string, number> = { none: 0, minor: 1, major: 2, critical: 3 };
const rank = (impact: string | null) => IMPACT_RANK[impact ?? "none"] ?? 0;

function OnChain({ label, href, value }: { label: string; href: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>
        <a href={href} target="_blank" rel="noopener noreferrer" className="tabular inline-flex items-center gap-1 font-mono hover:text-foreground hover:underline">
          {shortAddress(value, 6)}
          <ExternalLink className="size-3 text-muted-foreground" aria-hidden />
          <span className="sr-only">(opens Solana Explorer)</span>
        </a>
      </dd>
    </div>
  );
}
