import { cn } from "@/lib/utils";
import type { Cell, CellState } from "@/lib/monitoring/health";

const CELL: Record<CellState, string> = {
  up: "bg-up/85",
  degraded: "bg-degraded",
  down: "bg-down",
  empty: "bg-muted",
};

function describe(c: Cell): string {
  const when = new Date(c.from).toUTCString().slice(5, 22);
  if (c.state === "empty") return `${when} UTC: no checks`;
  const lat = c.latency !== null ? `, ${c.latency} ms` : "";
  return `${when} UTC: ${c.total - c.failed}/${c.total} checks OK${lat}`;
}

/** 90 cells, oldest left. Each cell carries its own tooltip; the bar has a text summary. */
export function UptimeBar({ cells, label, className }: { cells: Cell[]; label: string; className?: string }) {
  const counted = cells.filter((c) => c.state !== "empty");
  const bad = counted.filter((c) => c.state !== "up").length;
  const summary =
    counted.length === 0
      ? `${label}: no checks in this period`
      : `${label}: ${bad} of ${counted.length} periods had failed checks`;
  return (
    <div role="img" aria-label={summary} className={cn("flex h-7 items-stretch gap-px", className)}>
      {cells.map((c) => (
        <span key={c.from} title={describe(c)} className={cn("min-w-0 flex-1 rounded-none", CELL[c.state])} />
      ))}
    </div>
  );
}
