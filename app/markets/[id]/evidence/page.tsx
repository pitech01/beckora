import { BackLink } from "@/components/BackLink";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { RuleBox } from "@/components/market/RuleBox";
import { VerifyHash } from "@/components/resolution/VerifyHash";
import { getMarket } from "@/lib/db/queries";
import { formatUtc } from "@/lib/markets";
import type { Evidence } from "@/lib/resolution/evaluate";
import { explorerTxUrl } from "@/lib/solana/constants";
import { formatPct } from "@/lib/solana/format";
import { cn } from "@/lib/utils";

export default function EvidencePage({ params }: PageProps<"/markets/[id]/evidence">) {
  return (
    <div className="mx-auto w-full max-w-4xl px-4 pt-8 pb-20">
      <Suspense fallback={<p className="text-muted-foreground">Loading evidence…</p>}>
        <EvidenceView params={params} />
      </Suspense>
    </div>
  );
}

async function EvidenceView({ params }: Pick<PageProps<"/markets/[id]/evidence">, "params">) {
  await connection();
  const { id } = await params;
  const market = await getMarket(id);
  if (!market) notFound();
  const evidence = market.evidence as Evidence | null;

  return (
    <>
      <BackLink fallbackHref={`/markets/${market.id}`} fallbackLabel="Back to the market" />
      <p className="mt-4 text-sm text-muted-foreground">Resolution evidence</p>
      <h1 className="font-display mt-1 text-2xl leading-tight font-semibold tracking-tight text-balance md:text-3xl">{market.question}</h1>

      {!evidence || !market.evidence_hash ? (
        <p className="mt-6 panel p-4 text-sm text-muted-foreground">
          This market hasn&rsquo;t been resolved yet. Evidence is frozen and published here when its window closes at{" "}
          {formatUtc(market.window_end)}.
        </p>
      ) : (
        <Resolved market={market} evidence={evidence} hash={market.evidence_hash} />
      )}
    </>
  );
}

function Resolved({
  market,
  evidence,
  hash,
}: {
  market: NonNullable<Awaited<ReturnType<typeof getMarket>>>;
  evidence: Evidence;
  hash: string;
}) {
  const yes = evidence.outcome === "YES";
  const jsonUrl = `/api/markets/${market.id}/evidence`;
  const failedChecks = evidence.checks.filter((c) => !c.ok).length;
  const memoText = `beckora:v1:${market.market_pda}:${evidence.outcome}:${hash}`;

  return (
    <div className="mt-6 space-y-8">
      <section aria-labelledby="outcome-heading" className="panel p-5">
        <h2 id="outcome-heading" className="text-sm text-muted-foreground">
          Outcome{market.resolved_at ? `, resolved ${formatUtc(market.resolved_at)}` : ""}
        </h2>
        <p className={cn("mt-2 font-display text-3xl font-semibold tracking-tight", yes ? "text-yes" : "text-no")}>
          {yes ? "YES, it went down" : "NO, it stayed up"}
        </p>
        {evidence.reasons.length > 0 ? (
          <ul className="mt-3 list-disc space-y-1 pl-5 text-[15px]">
            {evidence.reasons.map((r) => (
              <li key={r}>{r}.</li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-[15px]">No condition in the rule was met between {formatUtc(evidence.market.windowStart)} and {formatUtc(evidence.market.windowEnd)}.</p>
        )}
      </section>

      <RuleBox
        rule={evidence.market.rule}
        provider={market.service.name}
        windowStart={evidence.market.windowStart}
        windowEnd={evidence.market.windowEnd}
      />

      {evidence.probes && (
        <section aria-labelledby="probes-heading">
          <h2 id="probes-heading" className="text-lg font-medium">
            Probe results in the window
          </h2>
          {evidence.probes.regions.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">No probe recorded a check during the window.</p>
          ) : (
            <div className="mt-3 overflow-x-auto panel">
              <table className="w-full min-w-[34rem] text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr className="border-b border-border">
                    <th scope="col" className="px-4 py-2 font-normal">Location</th>
                    <th scope="col" className="px-4 py-2 text-right font-normal">Checks</th>
                    <th scope="col" className="px-4 py-2 text-right font-normal">Failed</th>
                    <th scope="col" className="px-4 py-2 text-right font-normal">Longest failed run</th>
                    <th scope="col" className="px-4 py-2 text-right font-normal">Coverage</th>
                    <th scope="col" className="px-4 py-2 font-normal">Rule met</th>
                  </tr>
                </thead>
                <tbody className="tabular font-mono">
                  {evidence.probes.regions.map((r) => (
                    <tr key={r.region} className="border-b border-border last:border-0">
                      <td className="px-4 py-2 font-sans">{r.region}</td>
                      <td className="px-4 py-2 text-right">{r.checks}</td>
                      <td className="px-4 py-2 text-right">{r.failed}</td>
                      <td className="px-4 py-2 text-right">
                        {r.longestFailureRun} of {evidence.probes!.required?.consecutiveFailures}
                      </td>
                      <td className="px-4 py-2 text-right">{formatPct(r.coverage, 0)}</td>
                      <td className={cn("px-4 py-2 font-sans", r.trippedAt ? "text-yes" : "text-muted-foreground")}>
                        {r.trippedAt ? `Yes, at ${r.trippedAt.slice(11, 19)} UTC` : "No"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {evidence.probes.fallback && (
            <p className="mt-2 text-sm text-muted-foreground">
              The rule asks for {evidence.probes.fallback.ruleMinRegions} probe locations. Only{" "}
              {evidence.probes.fallback.activeRegions} location{evidence.probes.fallback.activeRegions === 1 ? " was" : "s were"} active
              when this market resolved, so {evidence.probes.required?.minRegions} was applied.
            </p>
          )}
          {evidence.probes.regions.some((r) => r.coverage < 0.8) && (
            <p className="mt-2 text-sm text-degraded">
              Some locations recorded fewer than 80% of the expected one-per-minute checks. The rule only counts checks that
              were recorded, so gaps can hide an outage.
            </p>
          )}
        </section>
      )}

      {evidence.statusPage && (
        <section aria-labelledby="statuspage-heading">
          <h2 id="statuspage-heading" className="text-lg font-medium">
            Status page incidents at {evidence.statusPage.minImpact} impact or higher
          </h2>
          {evidence.statusPage.qualifying.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">None overlapped the window.</p>
          ) : (
            <ul className="mt-3 divide-y divide-border panel overflow-hidden text-sm">
              {evidence.statusPage.qualifying.map((i) => (
                <li key={i.id} className="px-4 py-3">
                  <p className="font-medium">{i.name ?? i.id}</p>
                  <p className="text-xs text-muted-foreground">
                    {i.started_at ? formatUtc(i.started_at) : "Start unknown"}, {i.impact} impact
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section aria-labelledby="onchain-heading" className="panel p-5">
        <h2 id="onchain-heading" className="text-lg font-medium">
          Anchored on Solana
        </h2>
        <dl className="mt-3 space-y-3 text-sm">
          <div>
            <dt className="text-muted-foreground">Evidence hash (sha256)</dt>
            <dd className="tabular mt-0.5 font-mono break-all">{hash}</dd>
          </div>
          {market.memo_tx && (
            <div>
              <dt className="text-muted-foreground">Memo transaction</dt>
              <dd className="mt-0.5">
                <a href={explorerTxUrl(market.memo_tx)} target="_blank" rel="noopener noreferrer" className="tabular font-mono break-all hover:underline">
                  {market.memo_tx}
                </a>
              </dd>
            </div>
          )}
          {market.resolve_tx && market.resolve_tx !== "already-resolved" && (
            <div>
              <dt className="text-muted-foreground">pm-AMM resolve transaction</dt>
              <dd className="mt-0.5">
                <a href={explorerTxUrl(market.resolve_tx)} target="_blank" rel="noopener noreferrer" className="tabular font-mono break-all hover:underline">
                  {market.resolve_tx}
                </a>
              </dd>
            </div>
          )}
        </dl>
        <VerifyHash evidenceUrl={jsonUrl} expectedHash={hash} />
      </section>

      <section aria-labelledby="verify-heading">
        <h2 id="verify-heading" className="text-lg font-medium">
          Verify it yourself
        </h2>
        <ol className="mt-3 list-decimal space-y-2 pl-5 text-[15px]">
          <li>
            Download the{" "}
            <a href={jsonUrl} className="font-medium underline underline-offset-4">
              evidence file
            </a>
            . It holds every check and incident the rule was applied to.
          </li>
          <li>
            Hash it: <code className="rounded-none bg-secondary px-1.5 py-0.5 font-mono text-sm break-all">sha256sum evidence.json</code>. The
            result must equal the hash above.
          </li>
          <li>
            Open the memo transaction. Its memo reads{" "}
            <code className="rounded-none bg-secondary px-1.5 py-0.5 font-mono text-sm break-all">{memoText}</code>, signed by the
            resolver wallet that created the market.
          </li>
          <li>Re-apply the rule above to the checks in the file and confirm you get {evidence.outcome}.</li>
        </ol>
      </section>

      <section aria-labelledby="json-heading">
        <details className="panel overflow-hidden">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
            <span id="json-heading">Evidence JSON</span>
          </summary>
          <p className="border-t border-border px-4 pt-3 text-xs text-muted-foreground">
            Formatted for reading. The hash is taken over the compact{" "}
            <a href={jsonUrl} className="underline underline-offset-4">
              evidence file
            </a>{" "}
            (keys sorted, no spaces).
          </p>
          <pre className="tabular max-h-96 overflow-auto px-4 py-3 font-mono text-xs leading-relaxed">
            {JSON.stringify(evidence, null, 2)}
          </pre>
        </details>
      </section>

      <section aria-labelledby="checks-heading">
        <details className="panel overflow-hidden">
          <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
            <span id="checks-heading">
              All {evidence.checks.length} checks in the window ({failedChecks} failed)
            </span>
          </summary>
          <div className="max-h-96 overflow-auto border-t border-border">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-background text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2 font-normal">Time (UTC)</th>
                  <th scope="col" className="px-4 py-2 font-normal">Location</th>
                  <th scope="col" className="px-4 py-2 font-normal">Result</th>
                  <th scope="col" className="px-4 py-2 font-normal">Detail</th>
                </tr>
              </thead>
              <tbody className="tabular font-mono">
                {evidence.checks.map((c) => (
                  <tr key={`${c.region}-${c.checked_at}`} className="border-t border-border">
                    <td className="px-4 py-1.5">{c.checked_at.slice(11, 19)}</td>
                    <td className="px-4 py-1.5 font-sans">{c.region}</td>
                    <td className={cn("px-4 py-1.5 font-sans", c.ok ? "text-up" : "text-down")}>{c.ok ? "Up" : "Failed"}</td>
                    <td className="px-4 py-1.5 text-muted-foreground">{c.error ?? c.status_code ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </div>
  );
}
