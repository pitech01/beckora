"use client";

import { useEffect, useState } from "react";

function parts(ms: number, compact = false): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (compact && d > 0) return d === 1 ? "1 day" : `${d} days`;
  if (compact && h === 0) return `${m} min`;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${String(sec).padStart(2, "0")}s`;
}

/** Live time remaining until `to`; shows `doneLabel` once it passes. `compact` shows whole days only when a day or more is left. */
export function Countdown({ to, doneLabel = "Window closed", compact = false }: { to: string; doneLabel?: string; compact?: boolean }) {
  const target = new Date(to).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  if (now === null) return <span className="tabular font-mono">…</span>;
  const left = target - now;
  return <span className="tabular font-mono">{left > 0 ? parts(left, compact) : doneLabel}</span>;
}
