import { formatUtc } from "@/lib/markets";
import type { OutageRule } from "@/lib/resolution/rules";

/** The exact resolution rule in plain English, rendered from the rule stored with the market. */
export function RuleBox({
  rule,
  provider,
  windowStart,
  windowEnd,
  appliedMinRegions,
}: {
  rule: OutageRule;
  provider: string;
  windowStart: string;
  windowEnd: string;
  /** Probe locations currently required, when lower than the rule's (production with one active location). */
  appliedMinRegions?: number;
}) {
  const conditions: React.ReactNode[] = [];
  if (rule.statusPage) {
    conditions.push(
      <>
        {provider}&rsquo;s official status page reports an incident of <strong>{rule.statusPage.minImpact}</strong> impact
        or higher
      </>,
    );
  }
  if (rule.probes) {
    const { minRegions, consecutiveFailures } = rule.probes;
    conditions.push(
      <>
        Beckora probes from at least <strong>{minRegions}</strong> location{minRegions === 1 ? "" : "s"} each record{" "}
        <strong>{consecutiveFailures} consecutive</strong> failed checks
      </>,
    );
  }
  return (
    <section aria-labelledby="rule-heading" className="panel p-4">
      <h2 id="rule-heading" className="mb-2 text-sm font-medium text-muted-foreground">
        How this market resolves
      </h2>
      <p className="text-[15px] leading-relaxed">
        Resolves <strong className="text-yes">YES</strong> if, between {formatUtc(windowStart)} and {formatUtc(windowEnd)},{" "}
        {conditions.map((c, i) => (
          <span key={i}>
            {i > 0 && <strong>, or </strong>}
            {c}
          </span>
        ))}
        . Otherwise resolves <strong className="text-no">NO</strong> at {formatUtc(windowEnd)}.
      </p>
      {rule.probes && appliedMinRegions !== undefined && appliedMinRegions < rule.probes.minRegions && (
        <p className="mt-3 text-sm text-degraded">
          Fewer than two probe locations are reporting right now, so the probe condition currently needs{" "}
          {appliedMinRegions} location.
          If a second location reports in the 10 minutes before resolution, the full {rule.probes.minRegions} apply. The
          evidence records which threshold was used.
        </p>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        A failed check is no answer, a timeout after 10 s, or an HTTP 5xx. Replies such as 401, 403 or 429 count as up:
        the service answered.
      </p>
    </section>
  );
}
