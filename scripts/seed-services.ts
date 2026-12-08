/** Upserts the monitored services (by slug). Safe to re-run. */
import { must, serviceDb } from "@/lib/db/client";
import { serverEnv } from "@/lib/env";
import { serviceSeeds } from "@/lib/monitoring/services";

async function main() {
  const seeds = serviceSeeds(serverEnv().NEXT_PUBLIC_APP_URL);
  const rows = must(
    await serviceDb().from("services").upsert(seeds, { onConflict: "slug" }).select("id, slug, probe_url"),
    "upsert services",
  );
  console.table(rows);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
