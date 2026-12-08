import { LiveDot } from "@/components/LiveDot";
import { PHASE_LABEL, type MarketPhase } from "@/lib/markets";
import { cn } from "@/lib/utils";

const TONE: Record<MarketPhase, string> = {
  open: "bg-up font-medium text-black",
  resolving: "bg-secondary text-muted-foreground",
  failed: "bg-degraded/15 text-degraded",
  resolved_yes: "bg-yes/15 text-yes",
  resolved_no: "bg-no/15 text-no",
};

/** Market phase as a word in a mono pill; open trading is the solid green "live" pill. */
export function PhaseBadge({ phase, className }: { phase: MarketPhase; className?: string }) {
  return (
    <span className={cn("pill shrink-0 whitespace-nowrap", TONE[phase], className)}>
      {phase === "open" && <LiveDot />}
      {PHASE_LABEL[phase]}
    </span>
  );
}
