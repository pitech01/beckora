"use client";

import { useEffect, useRef } from "react";

/**
 * Ambient particle field for the hero: a grid of small square dots that drift in slow clusters,
 * coloured purple → blue → green across the width, brightening near the pointer. Decorative only.
 * Pauses off-screen and in hidden tabs; draws one still frame when motion is reduced.
 * Elements marked `data-particles-quiet` (inside the same parent) stay clear of dots, with a soft edge.
 */

const QUIET_PAD = 28; // px of clear space around quiet elements
const QUIET_FADE = 90; // px over which dots fade back in

interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
}

/** 0 inside a quiet box (plus padding), rising to 1 over QUIET_FADE px outside it. */
function quietFactor(px: number, py: number, boxes: Box[]): number {
  let k = 1;
  for (const q of boxes) {
    const dx = Math.max(q.l - px, 0, px - q.r);
    const dy = Math.max(q.t - py, 0, py - q.b);
    const d = Math.hypot(dx, dy) - QUIET_PAD;
    k = Math.min(k, Math.max(0, Math.min(1, d / QUIET_FADE)));
  }
  return k;
}

const CELL = 11; // px between dots
const FPS = 30;
const STOPS: [number, number, number][] = [
  [153, 69, 255], // Solana purple
  [25, 162, 255], // blue
  [20, 241, 149], // Solana green
];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

function colorAt(t: number): string {
  const seg = t < 0.5 ? 0 : 1;
  const k = t < 0.5 ? t * 2 : (t - 0.5) * 2;
  const [a, b] = [STOPS[seg], STOPS[seg + 1]];
  return `${Math.round(a[0] + (b[0] - a[0]) * k)},${Math.round(a[1] + (b[1] - a[1]) * k)},${Math.round(a[2] + (b[2] - a[2]) * k)}`;
}

function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Smooth 0..1 field from a few drifting waves: slow-moving clusters of dots. */
function field(x: number, y: number, t: number): number {
  const v =
    Math.sin(x * 0.045 + t * 0.21) +
    Math.sin(y * 0.07 - t * 0.17) +
    Math.sin((x + y) * 0.03 + t * 0.12) +
    Math.sin(Math.hypot(x - 60, y - 30) * 0.06 - t * 0.25);
  return (v + 4) / 8;
}

export function Particles({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pointer = { x: -1e4, y: -1e4 };
    let visible = true;
    let raf = 0;
    let last = 0;
    let colors: string[] = [];
    let quiet: Box[] = [];

    function size() {
      const { width, height } = canvas!.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.round(width * dpr);
      canvas!.height = Math.round(height * dpr);
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cols = Math.ceil(width / CELL);
      colors = Array.from({ length: cols }, (_, x) => colorAt(cols > 1 ? x / (cols - 1) : 0));
      const origin = canvas!.getBoundingClientRect();
      quiet = [...(canvas!.parentElement?.querySelectorAll<HTMLElement>("[data-particles-quiet]") ?? [])].map((el) => {
        const r = el.getBoundingClientRect();
        return { l: r.left - origin.left, t: r.top - origin.top, r: r.right - origin.left, b: r.bottom - origin.top };
      });
    }

    function draw(t: number) {
      const { width, height } = canvas!.getBoundingClientRect();
      ctx!.clearRect(0, 0, width, height);
      const cols = Math.ceil(width / CELL);
      const rows = Math.ceil(height / CELL);
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const px = x * CELL + CELL / 2;
          const py = y * CELL + CELL / 2;
          const calm = quietFactor(px, py, quiet);
          if (calm === 0) continue;
          const near = Math.max(0, 1 - Math.hypot(px - pointer.x, py - pointer.y) / 160);
          const twinkle = (hash(x, y) - 0.5) * 0.25 * Math.sin(t * 1.3 + hash(y, x) * 6.28);
          const d = (field(x, y, t) * 1.1 - 0.17 + twinkle + near * 0.45) * calm;
          if (d <= BAYER[(y % 4) * 4 + (x % 4)]) continue;
          const alpha = Math.min(0.75, (0.26 + d * 0.45 + near * 0.25) * calm);
          const s = d > 0.8 ? 3 : 2;
          ctx!.fillStyle = `rgba(${colors[x]},${alpha.toFixed(2)})`;
          ctx!.fillRect(px - s / 2, py - s / 2, s, s);
        }
      }
    }

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      if (!visible || document.hidden || now - last < 1000 / FPS) return;
      last = now;
      draw(now / 1000);
    }

    size();
    if (reduce) draw(12);
    else raf = requestAnimationFrame(frame);

    const ro = new ResizeObserver(() => {
      size();
      if (reduce) draw(12);
    });
    ro.observe(canvas);
    const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
    io.observe(canvas);
    const move = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      pointer.x = e.clientX - r.left;
      pointer.y = e.clientY - r.top;
    };
    const leave = () => {
      pointer.x = pointer.y = -1e4;
    };
    if (!reduce) {
      window.addEventListener("pointermove", move, { passive: true });
      document.addEventListener("pointerleave", leave);
    }
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={className} />;
}
