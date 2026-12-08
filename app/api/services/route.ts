import { connection } from "next/server";
import { listServices } from "@/lib/db/queries";

export async function GET() {
  await connection();
  return Response.json({ services: await listServices() });
}
