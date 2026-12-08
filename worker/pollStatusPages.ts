import { must, serviceDb } from "@/lib/db/client";
import type { Service } from "@/lib/db/types";
import { fetchIncidents } from "@/lib/monitoring/statuspage";

/** Upserts the latest ~50 incidents from every service that has a Statuspage. */
export async function pollStatusPages(): Promise<void> {
  const db = serviceDb();
  const services = must(
    await db.from("services").select("*").not("statuspage_url", "is", null),
    "load services",
  ) as Service[];

  const results = await Promise.allSettled(
    services.map(async (s) => {
      const incidents = await fetchIncidents(s.statuspage_url!, s.statuspage_component);
      if (incidents.length === 0) return `${s.slug}:0`;
      const { error } = await db.from("incidents").upsert(
        incidents.map((i) => ({
          id: i.id,
          name: i.name,
          impact: i.impact,
          status: i.status,
          started_at: i.started_at,
          resolved_at: i.resolved_at,
          url: i.url,
          raw: i.raw,
          service_id: s.id,
          fetched_at: new Date().toISOString(),
        })),
      );
      if (error) throw new Error(`${s.slug}: ${error.message}`);
      return `${s.slug}:${incidents.length}`;
    }),
  );

  const ok = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const failed = results.flatMap((r) => (r.status === "rejected" ? [String(r.reason)] : []));
  console.log(`[statuspages] ${ok.join(" ")}${failed.length ? ` | errors: ${failed.join("; ")}` : ""}`);
}
