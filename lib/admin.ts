import { timingSafeEqual } from "node:crypto";
import { serverEnv } from "@/lib/env";

/** Returns a 401 Response unless the request carries the correct x-admin-secret header. */
export function requireAdmin(req: Request): Response | null {
  const given = Buffer.from(req.headers.get("x-admin-secret") ?? "");
  const expected = Buffer.from(serverEnv().ADMIN_SECRET);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}
