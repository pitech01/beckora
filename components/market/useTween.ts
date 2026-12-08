"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Follows `target` with a short ease-out count, so a changing price visibly
 * moves to its new value. Jumps straight there on first value and when the
 * viewer prefers reduced motion. Returns the value to display and a counter
 * that increments on each real change (use it as a key to replay a flash).
 */
export function useTween(target: number | undefined, ms = 700): { value: number | undefined; changes: number } {
  const [value, setValue] = useState(target);
  const [changes, setChanges] = useState(0);
  const from = useRef(target);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    const start = from.current;
    if (target === undefined || start === undefined || start === target) {
      from.current = target;
      frame.current = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(frame.current!);
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = reduce ? 1 : Math.min(1, (now - t0) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      setValue(start + (target - start) * eased);
      if (k < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame((now) => {
      setChanges((c) => c + 1);
      step(now);
    });
    from.current = target;
    return () => cancelAnimationFrame(frame.current!);
  }, [target, ms]);

  return { value, changes };
}
