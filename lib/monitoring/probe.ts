import type { Service } from "@/lib/db/types";

export interface ProbeResult {
  ok: boolean;
  status_code: number | null;
  latency_ms: number | null;
  error: string | null;
}

const TIMEOUT_MS = 10_000;

/**
 * One HTTP check. UP = the service answered with status < 500 (4xx such as
 * 401/403/429 still means it is alive). JSON-RPC POST probes also require
 * `result === "ok"` (Solana getHealth).
 */
export async function probe(service: Pick<Service, "probe_url" | "probe_method" | "probe_body">): Promise<ProbeResult> {
  const started = performance.now();
  try {
    const isPost = service.probe_method === "POST";
    const res = await fetch(service.probe_url, {
      method: service.probe_method,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        "User-Agent": "BeckoraMonitor/1.0",
        ...(isPost ? { "Content-Type": "application/json" } : {}),
      },
      body: isPost ? JSON.stringify(service.probe_body ?? {}) : undefined,
    });
    const latency_ms = Math.round(performance.now() - started);
    let ok = res.status < 500;
    let error: string | null = ok ? null : `HTTP ${res.status}`;
    if (ok && isPost) {
      const body = (await res.json().catch(() => null)) as { result?: unknown; error?: { message?: string } } | null;
      ok = body?.result === "ok";
      if (!ok) error = body?.error?.message ?? "RPC health not ok";
    } else {
      await res.body?.cancel().catch(() => undefined);
    }
    return { ok, status_code: res.status, latency_ms, error };
  } catch (err) {
    const timedOut = err instanceof DOMException && err.name === "TimeoutError";
    return {
      ok: false,
      status_code: null,
      latency_ms: timedOut ? TIMEOUT_MS : null,
      error: timedOut ? "timeout" : err instanceof Error ? err.message.slice(0, 200) : "network error",
    };
  }
}
