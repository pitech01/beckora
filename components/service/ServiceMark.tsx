import { cn } from "@/lib/utils";

/** Monogram tile standing in for a provider logo (we don't ship third-party marks). */
export function ServiceMark({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-secondary font-display text-xs font-semibold text-foreground",
        className,
      )}
    >
      {name.replace(/^Beckora /, "").charAt(0)}
    </span>
  );
}
