import { must, serviceDb } from "@/lib/db/client";
import type { Service } from "@/lib/db/types";
import { probe } from "@/lib/monitoring/probe";

/** Probes every service once in parallel (10 s timeout each) and inserts one `checks` row per service. Returns rows written. */
export async function runProbes(region: string): Promise<number> {
  const db = serviceDb();
  const services = must(await db.from("services").select("*").order("id"), "load services") as Service[];

  const rows = await Promise.all(services.map(async (s) => ({ service_id: s.id, region, ...(await probe(s)) })));

  const { error } = await db.from("checks").insert(rows);
  if (error) throw new Error(`insert checks: ${error.message}`);

  const summary = rows
    .map((r, i) => `${services[i].slug}:${r.ok ? "up" : "DOWN"}${r.latency_ms !== null ? `(${r.latency_ms}ms)` : ""}`)
    .join(" ");
  console.log(`[probes ${region}] ${summary}`);
  return rows.length;
}
