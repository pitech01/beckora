import { serverEnv } from "@/lib/env";
import { pollStatusPages } from "./pollStatusPages";
import { resolveMarkets } from "./resolveMarkets";
import { runProbes } from "./runProbes";

const STATUSPAGE_INTERVAL_MS = 5 * 60_000;

const env = serverEnv(); // fail fast with a list of missing vars
let running = false;
let stopping = false;
let lastStatusPoll = 0;

async function tick(): Promise<void> {
  if (running) {
    console.warn("[worker] previous tick still running, skipping");
    return;
  }
  running = true;
  try {
    const jobs: Promise<void>[] = [runProbes(env.WORKER_REGION), resolveMarkets()];
    if (Date.now() - lastStatusPoll >= STATUSPAGE_INTERVAL_MS) {
      lastStatusPoll = Date.now();
      jobs.push(pollStatusPages());
    }
    const results = await Promise.allSettled(jobs);
    for (const r of results) if (r.status === "rejected") console.error("[worker]", r.reason);
  } finally {
    running = false;
  }
}

console.log(`[worker] region=${env.WORKER_REGION} interval=${env.WORKER_INTERVAL_MS}ms`);
void tick();
const timer = setInterval(() => void tick(), env.WORKER_INTERVAL_MS);

async function shutdown(signal: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  console.log(`[worker] ${signal} received, finishing current tick…`);
  clearInterval(timer);
  const deadline = Date.now() + 15_000;
  while (running && Date.now() < deadline) await new Promise((r) => setTimeout(r, 200));
  process.exit(0);
}
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
