"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Market } from "@/lib/db/types";
import { DEFAULT_RULE, DEMO_RULE } from "@/lib/resolution/rules";
import { cn } from "@/lib/utils";
import { adminPost, useNow } from "./adminApi";

export interface AdminService {
  slug: string;
  name: string;
  isDemo: boolean;
  hasStatusPage: boolean;
}

type Preset = "standard" | "probes";
const PRESETS: Record<Preset, { label: string; minRegions: number }> = {
  standard: {
    label: `Standard: status page ${DEFAULT_RULE.statusPage!.minImpact} impact or worse, or ${DEFAULT_RULE.probes!.minRegions} locations × ${DEFAULT_RULE.probes!.consecutiveFailures} failed checks`,
    minRegions: DEFAULT_RULE.probes!.minRegions,
  },
  probes: {
    label: `Probes only: ${DEMO_RULE.probes!.minRegions} location × ${DEMO_RULE.probes!.consecutiveFailures} failed checks`,
    minRegions: DEMO_RULE.probes!.minRegions,
  },
};

export const selectClass =
  "h-8 w-full rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30";

/** "YYYY-MM-DDTHH:mm" in UTC, for a datetime-local input that we label as UTC. */
function toUtcInput(d: Date): string {
  return d.toISOString().slice(0, 16);
}
function fromUtcInput(v: string): Date {
  return new Date(`${v}:00Z`);
}
function defaultsFor(s: AdminService | undefined) {
  const start = new Date(Math.ceil(Date.now() / 60_000) * 60_000 + 60_000);
  const end = new Date(start.getTime() + (s?.isDemo ? 30 * 60_000 : 48 * 3_600_000));
  return {
    start: toUtcInput(start),
    end: toUtcInput(end),
    seed: s?.isDemo ? 50 : 10,
    preset: (s?.hasStatusPage && !s.isDemo ? "standard" : "probes") as Preset,
  };
}

export function CreateMarketForm({
  secret,
  services,
  regionsOnline,
}: {
  secret: string;
  services: AdminService[];
  regionsOnline: number;
}) {
  const router = useRouter();
  const id = useId();
  const [slug, setSlug] = useState(services.find((s) => s.isDemo)?.slug ?? services[0]?.slug ?? "");
  const service = services.find((s) => s.slug === slug);
  const [form, setForm] = useState(() => ({ ...defaultsFor(service), liquidity: 50, question: "" }));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Market | null>(null);

  function pickService(next: string) {
    setSlug(next);
    setForm((f) => ({ ...f, ...defaultsFor(services.find((s) => s.slug === next)) }));
  }

  const now = useNow();
  const start = fromUtcInput(form.start);
  const end = fromUtcInput(form.end);
  const minutes = Math.round((end.getTime() - start.getTime()) / 60_000);
  let problem: string | null = null;
  if (!service) problem = "Pick a service.";
  else if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) problem = "Enter a start and end time.";
  else if (start.getTime() < now - 60_000) problem = "The window can't start in the past.";
  else if (end.getTime() - now < 5 * 60_000) problem = "The window must end at least 5 minutes from now.";
  else if (minutes < 5) problem = "The window must be at least 5 minutes long.";
  else if (form.preset === "standard" && !service.hasStatusPage) problem = `${service.name} has no status page. Use the probes-only rule.`;
  else if (form.seed < 1 || form.seed > 99) problem = "Seed must be between 1% and 99%.";
  else if (form.liquidity < 50 || form.liquidity > 200) problem = "Liquidity must be between 50 and 200 mUSDC.";

  const regionWarning =
    regionsOnline < PRESETS[form.preset].minRegions
      ? `Only ${regionsOnline} probe location${regionsOnline === 1 ? " is" : "s are"} reporting. This rule needs ${PRESETS[form.preset].minRegions} to resolve YES from probes${form.preset === "standard" ? ", so until more workers run only the status page can trigger YES" : ""}.`
      : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (problem) return;
    setSubmitting(true);
    setError(null);
    setCreated(null);
    try {
      const { market } = await adminPost<{ market: Market }>("/api/markets", secret, {
        serviceSlug: slug,
        windowStart: start.toISOString(),
        windowEnd: end.toISOString(),
        seedPct: form.seed,
        liquidity: form.liquidity,
        rulePreset: form.preset,
        ...(form.question.trim() ? { question: form.question.trim() } : {}),
      });
      setCreated(market);
      toast.success("Market created on devnet");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  const field = (name: string) => `${id}-${name}`;
  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor={field("service")} className="text-sm">
            Service
          </label>
          <select id={field("service")} value={slug} onChange={(e) => pickService(e.target.value)} className={cn(selectClass, "mt-1.5")}>
            {services.map((s) => (
              <option key={s.slug} value={s.slug}>
                {s.name}
                {s.isDemo ? " (demo)" : s.hasStatusPage ? "" : " (no status page)"}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={field("start")} className="text-sm">
            Window start (UTC)
          </label>
          <Input id={field("start")} type="datetime-local" value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} className="mt-1.5" />
        </div>
        <div>
          <label htmlFor={field("end")} className="text-sm">
            Window end (UTC)
          </label>
          <Input id={field("end")} type="datetime-local" value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} className="mt-1.5" />
        </div>
        <div>
          <label htmlFor={field("seed")} className="text-sm">
            Starting YES odds (%)
          </label>
          <Input id={field("seed")} type="number" min={1} max={99} inputMode="numeric" value={form.seed} onChange={(e) => setForm({ ...form, seed: Number(e.target.value) })} className="tabular mt-1.5 font-mono" />
        </div>
        <div>
          <label htmlFor={field("liquidity")} className="text-sm">
            Liquidity (mUSDC, 50–200)
          </label>
          <Input id={field("liquidity")} type="number" min={50} max={200} inputMode="decimal" value={form.liquidity} onChange={(e) => setForm({ ...form, liquidity: Number(e.target.value) })} className="tabular mt-1.5 font-mono" />
        </div>
      </div>

      <fieldset>
        <legend className="text-sm">Resolution rule</legend>
        <div className="mt-1.5 space-y-2">
          {(Object.keys(PRESETS) as Preset[]).map((p) => {
            const disabled = p === "standard" && !service?.hasStatusPage;
            return (
              <label key={p} className={cn("flex items-start gap-2 text-sm", disabled && "opacity-50")}>
                <input type="radio" name={field("preset")} value={p} checked={form.preset === p} disabled={disabled} onChange={() => setForm({ ...form, preset: p })} className="mt-1 accent-[var(--yes)]" />
                <span>{PRESETS[p].label}</span>
              </label>
            );
          })}
        </div>
        {regionWarning && <p className="mt-2 text-xs text-degraded">{regionWarning}</p>}
      </fieldset>

      <div>
        <label htmlFor={field("question")} className="text-sm">
          Question <span className="text-muted-foreground">(optional)</span>
        </label>
        <Input
          id={field("question")}
          value={form.question}
          onChange={(e) => setForm({ ...form, question: e.target.value })}
          placeholder={service ? `Will ${service.name} have an outage between … and …?` : ""}
          className="mt-1.5"
        />
        <p className="mt-1 text-xs text-muted-foreground">Leave empty to generate it from the service and window.</p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!!problem || submitting}>
          {submitting ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {submitting ? "Creating on devnet…" : "Create market"}
        </Button>
        <p aria-live="polite" className="text-sm">
          {problem ? <span className="text-muted-foreground">{problem}</span> : null}
          {error ? <span className="text-down">{error}</span> : null}
          {created ? (
            <span className="text-up">
              Created.{" "}
              <Link href={`/markets/${created.id}`} className="underline underline-offset-4">
                Open the market
              </Link>
            </span>
          ) : null}
        </p>
      </div>
      <p className="text-xs text-muted-foreground">
        The resolver wallet creates the market and pays the liquidity, so it can resolve it later. Duration {minutes > 0 ? `${minutes} minutes` : "–"}.
      </p>
    </form>
  );
}
