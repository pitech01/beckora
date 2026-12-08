"use client";

import { Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { AutoRefresh } from "@/components/AutoRefresh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { WorkerHeartbeat } from "@/lib/db/heartbeat";
import type { Market } from "@/lib/db/types";
import { formatUtc } from "@/lib/markets";
import { cn } from "@/lib/utils";
import { adminPost, setAdminSecret, useAdminSecret, useNow } from "./adminApi";
import { CreateMarketForm, type AdminService } from "./CreateMarketForm";

export interface RegionBeat {
  region: string;
  lastCheckAt: string;
}

export interface PendingMarket {
  id: string;
  question: string;
  service: string;
  windowEnd: string;
  status: string;
  attempts: number;
  lastError: string | null;
}

const STALE_MS = 3 * 60_000;

export function AdminConsole({
  services,
  regions,
  demoUp,
  pending,
  heartbeat,
}: {
  services: AdminService[];
  regions: RegionBeat[];
  demoUp: boolean;
  pending: PendingMarket[];
  heartbeat: WorkerHeartbeat | null;
}) {
  const secret = useAdminSecret();
  const now = useNow();
  if (!secret) return <Unlock />;

  const online = regions.filter((r) => now - Date.parse(r.lastCheckAt) <= STALE_MS).length;

  return (
    <div className="mt-8 space-y-5">
      <AutoRefresh everyMs={30_000} />
      <div className="flex items-center justify-between gap-3">
        <span className="pill bg-up/15 text-up">Unlocked in this tab</span>
        <Button type="button" variant="outline" size="sm" onClick={() => setAdminSecret(null)}>
          <Lock aria-hidden />
          Lock
        </Button>
      </div>

      <Section id="heartbeat" title="Worker heartbeat" hint="The last tick, then the last check written by each probe location. Refreshes every 30 seconds.">
        <LastTick beat={heartbeat} now={now} />
        {regions.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No probe location has written a check in the last 24 hours.</p>
        ) : (
          <ul className="mt-3 well divide-y divide-border overflow-hidden">
            {regions.map((r) => {
              const age = now - Date.parse(r.lastCheckAt);
              const stale = age > STALE_MS;
              return (
                <li key={r.region} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                  <span className="flex items-center gap-2">
                    <span aria-hidden className={cn("size-2 rounded-full", stale ? "bg-down" : "bg-up")} />
                    {r.region}
                  </span>
                  <span className={cn("tabular font-mono", stale ? "text-down" : "text-muted-foreground")}>
                    {stale ? "Stale: " : ""}
                    {ago(age)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section id="demo" title="Demo service" hint="Beckora Demo API answers 200 when UP and 503 when DOWN. Probes see the change within a minute.">
        <DemoToggle secret={secret} up={demoUp} />
      </Section>

      <Section id="create" title="Create a market">
        <CreateMarketForm secret={secret} services={services} regionsOnline={online} />
      </Section>

      <Section
        id="override"
        title="Manual resolution"
        hint="For markets whose window has ended but aren't resolved yet. The override and your reason are recorded in the hashed evidence and shown publicly."
      >
        {pending.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing is waiting. Every ended market is resolved.</p>
        ) : (
          <ul className="space-y-4">
            {pending.map((m) => (
              <li key={m.id} className="well p-4">
                <OverrideForm secret={secret} market={m} />
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${id}-heading`} className="panel p-5 md:p-6">
      <h2 id={`${id}-heading`} className="text-lg font-medium">
        {title}
      </h2>
      {hint && <p className="mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** The heartbeat written by every cron or worker tick. */
function LastTick({ beat, now }: { beat: WorkerHeartbeat | null; now: number }) {
  if (!beat) {
    return (
      <p className="text-sm text-muted-foreground">
        No tick has run yet. In production the Supabase cron calls /api/cron/tick every minute; locally, run npm run worker.
      </p>
    );
  }
  const age = now - Date.parse(beat.at);
  const stale = age > STALE_MS;
  return (
    <div className="well px-4 py-3 text-sm">
      <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex items-center gap-2 font-medium">
          <span aria-hidden className={cn("size-2 rounded-full", stale ? "bg-down" : "bg-up")} />
          Last tick{stale ? " (stale)" : ""}
        </span>
        <span className={cn("tabular font-mono", stale ? "text-down" : "text-muted-foreground")}>{ago(age)}</span>
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        {beat.source === "cron" ? "Cron" : "Worker"} · {beat.region} · took {(beat.durationMs / 1000).toFixed(1)} s · {beat.checksWritten} checks ·{" "}
        {beat.incidentsUpdated === null ? "status pages not due" : `${beat.incidentsUpdated} incidents updated`} · {beat.marketsResolved} resolved
        {beat.marketsFailed > 0 && ` · ${beat.marketsFailed} failed`}
        {beat.resolutionSkipped && " · resolution skipped (another tick held the lock)"}
      </p>
      {beat.errors.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs break-words text-down">
          {beat.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 90) return `${s}s ago`;
  if (s < 5400) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

function Unlock() {
  const id = useId();
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!value) return;
    setChecking(true);
    setError(null);
    try {
      await adminPost("/api/admin/session", value);
      setAdminSecret(value);
    } catch (err) {
      setError(err instanceof Error && "status" in err && err.status === 401 ? "That secret is wrong." : String((err as Error).message));
    } finally {
      setChecking(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 max-w-sm panel p-4">
      <label htmlFor={id} className="text-sm">
        Admin secret
      </label>
      <Input id={id} type="password" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} className="mt-1.5" aria-describedby={`${id}-help`} />
      <p id={`${id}-help`} className="mt-1 text-xs text-muted-foreground">
        Kept in this tab only and sent with each admin request.
      </p>
      <Button type="submit" className="mt-3" disabled={!value || checking}>
        {checking ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {checking ? "Checking…" : "Unlock"}
      </Button>
      <p aria-live="polite" className="mt-2 text-sm text-down">
        {error}
      </p>
    </form>
  );
}

function DemoToggle({ secret, up }: { secret: string; up: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function set(next: boolean) {
    setBusy(true);
    try {
      await adminPost("/api/demo-service/toggle", secret, { up: next });
      toast.success(next ? "Demo service is UP" : "Demo service is DOWN");
      router.refresh();
    } catch (err) {
      toast.error("Couldn't change the demo service", { description: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <span className={cn("flex items-center gap-2 text-sm font-medium", up ? "text-up" : "text-down")}>
        <span aria-hidden className={cn("size-2 rounded-full", up ? "bg-up" : "bg-down")} />
        Currently {up ? "UP" : "DOWN"}
      </span>
      <Button type="button" variant="outline" disabled={busy} onClick={() => void set(!up)}>
        {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
        {up ? "Take it DOWN" : "Bring it back UP"}
      </Button>
    </div>
  );
}

function OverrideForm({ secret, market }: { secret: string; market: PendingMarket }) {
  const router = useRouter();
  const id = useId();
  const [outcome, setOutcome] = useState<"YES" | "NO" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = outcome !== null && reason.trim().length >= 10;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      await adminPost<{ market: Market }>(`/api/markets/${market.id}/resolve`, secret, { outcome, reason: reason.trim() });
      toast.success(`Resolved ${outcome} with an override`);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="text-xs text-muted-foreground">
        {market.service} · window ended {formatUtc(market.windowEnd)} · {market.status === "failed" ? "Needs review" : "Resolving"}
        {market.attempts > 0 && ` · ${market.attempts} failed attempt${market.attempts === 1 ? "" : "s"}`}
      </p>
      <Link href={`/markets/${market.id}`} className="mt-0.5 block font-medium hover:underline">
        {market.question}
      </Link>
      {market.lastError && <p className="mt-1 text-xs break-words text-down">Last error: {market.lastError}</p>}

      <fieldset className="mt-3">
        <legend className="text-sm">Outcome</legend>
        <div className="mt-1.5 flex gap-4 text-sm">
          {(["YES", "NO"] as const).map((o) => (
            <label key={o} className="flex items-center gap-2">
              <input type="radio" name={`${id}-outcome`} checked={outcome === o} onChange={() => setOutcome(o)} className="accent-[var(--yes)]" />
              {o}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor={`${id}-reason`} className="mt-3 block text-sm">
        Reason (shown publicly, at least 10 characters)
      </label>
      <textarea
        id={`${id}-reason`}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        rows={2}
        maxLength={500}
        className="mt-1.5 w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!ready || busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {busy ? "Resolving on devnet…" : outcome ? `Resolve ${outcome}` : "Resolve"}
        </Button>
        <p aria-live="polite" className="text-sm text-down">
          {error}
        </p>
      </div>
    </form>
  );
}
