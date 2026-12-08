/**
 * Points the demo service probe at {app URL}/api/demo-service/health.
 * Usage: npm run demo:set-url                        (uses NEXT_PUBLIC_APP_URL)
 *        npm run demo:set-url -- https://your.app    (explicit URL, e.g. production)
 */
import { must, serviceDb } from "@/lib/db/client";
import { serverVars } from "@/lib/env";

async function main() {
  const appUrl = process.argv[2] ?? serverVars("NEXT_PUBLIC_APP_URL").NEXT_PUBLIC_APP_URL;
  const parsed = new URL(appUrl); // throws on a malformed URL
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") {
    throw new Error(`Use an https URL (got ${appUrl})`);
  }
  const probeUrl = `${parsed.origin}/api/demo-service/health`;

  const rows = must(
    await serviceDb().from("services").update({ probe_url: probeUrl }).eq("is_demo", true).select("slug, probe_url"),
    "update demo service",
  ) as { slug: string; probe_url: string }[];
  if (rows.length === 0) throw new Error("No demo service found. Run npm run db:seed first.");
  console.table(rows);

  // Confirm the probe will see what we expect.
  const res = await fetch(probeUrl, { cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch((err: Error) => err);
  console.log(res instanceof Error ? `Warning: ${probeUrl} is unreachable: ${res.message}` : `${probeUrl} answered HTTP ${res.status}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
