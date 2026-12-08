"use client";

import { formatCents, formatPct } from "@/lib/solana/format";
import { OddsRail } from "./OddsRail";
import { unreachable, useMarketStates } from "./useMarketStates";
import { useTween } from "./useTween";

/** The market's odds: both outcomes as probability and token price, joined by the rail. */
export function LiveOdds({ pda }: { pda: string }) {
  const query = useMarketStates([pda]);
  const live = query.data?.get(pda);
  const target = live?.state.price;
  const { value: yes, changes } = useTween(target);
  if (unreachable(query)) return <p className="text-sm text-muted-foreground">Prices unavailable: the Solana RPC did not answer.</p>;
  return (
    <section aria-label="Current odds" className="panel p-5">
      <div className="flex items-end justify-between gap-4">
        <Side label="YES, it goes down" value={yes} className="text-yes" tint="var(--yes)" flash={changes} />
        <Side label="NO, it stays up" value={yes === undefined ? undefined : 1 - yes} className="text-no" tint="var(--no)" flash={changes} align="right" />
      </div>
      <OddsRail yes={target} thick className="mt-4" />
    </section>
  );
}

function Side({
  label,
  value,
  className,
  tint,
  flash,
  align,
}: {
  label: string;
  value: number | undefined;
  className: string;
  tint: string;
  flash: number;
  align?: "right";
}) {
  return (
    <div className={align === "right" ? "text-right" : undefined}>
      <p className="text-sm text-muted-foreground">{label}</p>
      <p
        key={flash}
        className={`tabular -mx-2 mt-1 rounded-lg px-2 font-display text-4xl font-semibold tracking-tight md:text-5xl ${flash > 0 ? "tick" : ""} ${className}`}
        style={{ "--tick": `color-mix(in oklab, ${tint} 18%, transparent)` } as React.CSSProperties}
      >
        {value === undefined ? "…" : formatPct(value, 0)}
      </p>
      <p className="tabular mt-1 font-mono text-xs text-muted-foreground">{value === undefined ? "" : `${formatCents(value)} per token`}</p>
    </div>
  );
}
