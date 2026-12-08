import { connection } from "next/server";
import { getDemoServiceUp } from "@/lib/db/queries";

/** The service Beckora controls: 200 when UP, 503 when toggled DOWN by the admin. */
export async function GET() {
  await connection();
  const up = await getDemoServiceUp();
  return Response.json(
    { service: "beckora-demo", status: up ? "up" : "down", at: new Date().toISOString() },
    { status: up ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
