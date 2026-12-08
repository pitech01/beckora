import Link from "next/link";
import { BackLink } from "@/components/BackLink";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { MarketCard } from "@/components/market/MarketCard";
import { LatencyChart } from "@/components/service/LatencyChart";
import { StatusLabel } from "@/components/service/StatusLabel";
import { UptimeBar } from "@/components/service/UptimeBar";
import {
  getService,
  latestChecks,
  listMarkets,
  serviceIncidents,
  serviceSeries,
  uptimeFor,
} from "@/lib/db/queries";
import type { Incident } from "@/lib/db/types";
import { formatUtc } from "@/lib/markets";
import { liveStatus } from "@/lib/monitoring/health";
import { formatPct } from "@/lib/solana/format";
import { cn } from "@/lib/utils";

const RANGES = { "24h": 24, "7d": 168 } as const;
type Range = keyof typeof RANGES;

export default function ServicePage({ params, searchParams }: PageProps<"/services/[slug]">) {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-8 pb-20">
      <BackLink fallbackHref="/#live-heading" fallbackLabel="All services" />
      <Suspense fallback={<p className="mt-6 text-muted-foreground">Loading service…</p>}>
        <ServiceView params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ServiceView({
  params,
  searchParams,
}: Pick<PageProps<"/services/[slug]">, "params" | "searchParams">) {
  await connection();
  const { slug } = await params;
  const rangeParam = (await searchParams).range;
  const range: Range = rangeParam === "7d" ? "7d" : "24h";
  const hours = RANGES[range];

  const service = await getService(slug);
  if (!service) notFound();

  const [series, up24, up7d, latest, incidents, markets] = await Promise.all([
    serviceSeries(service.id, hours),
    uptimeFor(service.id, 24),
    uptimeFor(service.id, 168),
    latestChecks(),
    service.statuspage_url ? serviceIncidents(service.id) : Promise.resolve([] as Incident[]),
    listMarkets({ serviceId: service.id }),
  ]);
  const own = latest.filter((c) => c.service_id === service.id);
  const newest = [...own].sort((a, b) => b.checked_at.localeCompare(a.checked_at))[0];
  const batch = markets.flatMap((m) => (m.market_pda ? [m.market_pda] : []));

  return (
    <>
      <AutoRefresh everyMs={60_000} />
      <header className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">{service.name}</h1>
          <p className="mt-1 text-sm break-all text-muted-foreground">
            Probing {service.probe_method === "POST" ? "JSON-RPC getHealth at " : ""}
            {service.probe_url}
          </p>
        </div>
        <StatusLabel status={liveStatus(own)} className="text-base" />
      </header>

      <dl className="mt-8 grid grid-cols-2 gap-4 border-y border-border py-5 md:grid-cols-4">
        <Stat label="Uptime, 24 hours" value={up24 !== null ? formatPct(up24, 2) : "No data"} />
        <Stat label="Uptime, 7 days" value={up7d !== null ? formatPct(up7d, 2) : "No data"} />
        <Stat label="Latest latency" value={newest?.ok && newest.latency_ms !== null ? `${newest.latency_ms} ms` : "–"} />
        <Stat label="Probe locations" value={own.length > 0 ? own.map((c) => c.region).join(", ") : "None yet"} />
      </dl>

      <section aria-labelledby="history-heading" className="mt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="history-heading" className="text-lg font-medium">
            Check history by location
          </h2>
          <nav aria-label="Time range" className="flex rounded-lg border border-border p-0.5 text-sm">
            {(Object.keys(RANGES) as Range[]).map((r) => (
              <Link
                key={r}
                href={`/services/${service.slug}${r === "24h" ? "" : `?range=${r}`}`}
                aria-current={r === range ? "page" : undefined}
                className={cn(
                  "rounded-md px-3 py-1 text-muted-foreground",
                  r === range && "bg-secondary text-foreground",
                )}
              >
                {r === "24h" ? "24 hours" : "7 days"}
              </Link>
            ))}
          </nav>
        </div>
        {series.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No checks recorded in this period yet.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {series.map((s) => (
              <div key={s.region}>
                <div className="mb-1.5 flex justify-between text-sm">
                  <span>{s.region}</span>
                  <span className="tabular font-mono text-muted-foreground">
                    {s.uptime !== null ? `${formatPct(s.uptime, 2)} up` : "No data"}
                  </span>
                </div>
                <UptimeBar cells={s.cells} label={`${service.name} from ${s.region}`} />
              </div>
            ))}
            <p className="text-xs text-muted-foreground">
              Each cell is {hours === 24 ? "16 minutes" : "about 2 hours"}. Amber: some checks failed. Red: most checks
              failed. Grey: no checks.
            </p>
          </div>
        )}
      </section>

      <section aria-labelledby="latency-heading" className="mt-10">
        <h2 id="latency-heading" className="mb-3 text-lg font-medium">
          Latency
        </h2>
        <div className="panel p-3">
          <LatencyChart series={series} hours={hours} />
        </div>
      </section>

      <section aria-labelledby="markets-heading" className="mt-10">
        <h2 id="markets-heading" className="text-lg font-medium">
          Markets on {service.name}
        </h2>
        {markets.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No markets on this service yet.</p>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {markets.map((m) => (
              <MarketCard key={m.id} market={m} batch={batch} />
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="incidents-heading" className="mt-10">
        <h2 id="incidents-heading" className="text-lg font-medium">
          Incidents from the official status page
        </h2>
        {!service.statuspage_url ? (
          <p className="mt-2 text-sm text-muted-foreground">
            {service.is_demo
              ? "The demo service has no status page. Its markets resolve from probes only."
              : `${service.name} has no compatible public status page, so its markets resolve from Beckora probes only.`}
          </p>
        ) : incidents.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">No incidents fetched yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border panel overflow-hidden">
            {incidents.map((i) => (
              <IncidentRow key={i.id} incident={i} />
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular mt-1 font-mono text-lg">{value}</dd>
    </div>
  );
}

const IMPACT_CLASS: Record<string, string> = {
  critical: "text-down",
  major: "text-down",
  minor: "text-degraded",
  none: "text-muted-foreground",
};

function IncidentRow({ incident: i }: { incident: Incident }) {
  return (
    <li className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
      <div className="min-w-0">
        {i.url ? (
          <a href={i.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">
            {i.name ?? "Untitled incident"}
          </a>
        ) : (
          <span className="font-medium">{i.name ?? "Untitled incident"}</span>
        )}
        <p className="text-xs text-muted-foreground">
          {i.started_at ? formatUtc(i.started_at) : "Start unknown"}
          {i.resolved_at ? `, resolved ${formatUtc(i.resolved_at)}` : ", ongoing"}
        </p>
      </div>
      <span className={cn("shrink-0 text-sm capitalize", IMPACT_CLASS[i.impact ?? "none"])}>
        {i.impact ?? "none"} impact
      </span>
    </li>
  );
}
