import { formatPct } from "@/lib/solana/format";
import { cn } from "@/lib/utils";

/**
 * The market in one line: YES (violet) and NO (cyan) split by their odds.
 * Draws in from the left when prices first arrive; later changes slide.
 * `yes` undefined draws an empty track while prices load.
 */
export function OddsRail({ yes, className, thick, delayMs }: { yes: number | undefined; className?: string; thick?: boolean; delayMs?: number }) {
  const pct = yes === undefined ? null : Math.min(100, Math.max(0, yes * 100));
  return (
    <div
      role="img"
      aria-label={pct === null ? "Odds loading" : `YES ${formatPct(yes!, 0)}, NO ${formatPct(1 - yes!, 0)}`}
      className={cn("w-full overflow-hidden rounded-none bg-muted", thick ? "h-2.5" : "h-1.5", className)}
    >
      {pct !== null && (
        <div className="rail-in flex h-full gap-0.5" style={delayMs ? ({ "--delay": `${delayMs}ms` } as React.CSSProperties) : undefined}>
          <span className="rounded-none bg-yes transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
          <span className="flex-1 rounded-none bg-no" />
        </div>
      )}
    </div>
  );
}
