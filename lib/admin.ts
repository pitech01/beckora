import { timingSafeEqual } from "node:crypto";
import { serverEnv, serverVars } from "@/lib/env";

/** Constant-time comparison of a request header against a secret. False if the secret is unset. */
function headerMatches(req: Request, header: string, secret: string | undefined): boolean {
  if (!secret) return false;
  const given = Buffer.from(req.headers.get(header) ?? "");
  const expected = Buffer.from(secret);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const unauthorized = () => Response.json({ error: "Unauthorized" }, { status: 401 });

/** Returns a 401 Response unless the request carries the correct x-admin-secret header. */
export function requireAdmin(req: Request): Response | null {
  return headerMatches(req, "x-admin-secret", serverEnv().ADMIN_SECRET) ? null : unauthorized();
}

/** Returns a 401 Response unless the request carries x-cron-secret matching CRON_SECRET (fails closed if unset). */
export function requireCron(req: Request): Response | null {
  return headerMatches(req, "x-cron-secret", serverVars("CRON_SECRET").CRON_SECRET) ? null : unauthorized();
}
