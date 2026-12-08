import { cn } from "@/lib/utils";
import type { LiveStatus } from "@/lib/monitoring/health";

const STYLES: Record<LiveStatus, { dot: string; text: string; label: string }> = {
  up: { dot: "bg-up", text: "text-up", label: "Up" },
  down: { dot: "bg-down", text: "text-down", label: "Down" },
  stale: { dot: "bg-degraded", text: "text-degraded", label: "No recent checks" },
  unknown: { dot: "bg-muted-foreground", text: "text-muted-foreground", label: "No data yet" },
};

/** Status as dot + word, so it never relies on colour alone. */
export function StatusLabel({ status, className }: { status: LiveStatus; className?: string }) {
  const s = STYLES[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-sm", s.text, className)}>
      <span aria-hidden className={cn("size-2 rounded-full", s.dot, status === "down" && "animate-pulse")} />
      {s.label}
    </span>
  );
}
