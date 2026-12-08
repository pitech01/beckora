import { cn } from "@/lib/utils";

/** A status dot with a slow ring, for things that are live right now. Decorative: pair it with text. */
export function LiveDot({ className }: { className?: string }) {
  return (
    <span aria-hidden className={cn("relative inline-flex size-1.5", className)}>
      <span className="live-ring absolute inset-0 rounded-full bg-current" />
      <span className="relative size-1.5 rounded-full bg-current" />
    </span>
  );
}
