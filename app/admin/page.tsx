import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminConsole } from "@/components/admin/AdminConsole";
import { getDemoServiceUp, getWorkerHeartbeat, latestChecks, listMarkets, listServices } from "@/lib/db/queries";

export const metadata: Metadata = { title: "Admin · Beckora", robots: { index: false } };

export default function AdminPage() {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 pt-10 pb-20">
      <h1 className="font-display text-3xl font-semibold tracking-tight">Admin</h1>
      <p className="mt-2 text-muted-foreground">Create markets, control the demo service and step in when resolution needs a human.</p>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <AdminData />
      </Suspense>
    </div>
  );
}

async function AdminData() {
  await connection();
  const [services, latest, demoUp, markets, heartbeat] = await Promise.all([
    listServices(),
    latestChecks(),
    getDemoServiceUp(),
    listMarkets(),
    getWorkerHeartbeat(),
  ]);

  const byRegion = new Map<string, string>();
  for (const c of latest) {
    const prev = byRegion.get(c.region);
    if (!prev || c.checked_at > prev) byRegion.set(c.region, c.checked_at);
  }
  const pending = endedUnresolved(markets).map((m) => ({
    id: m.id,
    question: m.question,
    service: m.service.name,
    windowEnd: m.window_end,
    status: m.status,
    attempts: m.resolve_attempts,
    lastError: m.last_error,
  }));

  return (
    <AdminConsole
      services={services.map((s) => ({ slug: s.slug, name: s.name, isDemo: s.is_demo, hasStatusPage: !!s.statuspage_url }))}
      regions={[...byRegion].map(([region, lastCheckAt]) => ({ region, lastCheckAt })).sort((a, b) => a.region.localeCompare(b.region))}
      demoUp={demoUp}
      pending={pending}
      heartbeat={heartbeat}
    />
  );
}

/** Markets whose window has ended but that aren't resolved yet. */
function endedUnresolved<T extends { window_end: string; status: string }>(markets: T[], now = Date.now()): T[] {
  return markets.filter((m) => Date.parse(m.window_end) <= now && !m.status.startsWith("resolved_"));
}
