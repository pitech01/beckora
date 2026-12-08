import { connection } from "next/server";
import { getService, recentChecks } from "@/lib/db/queries";

/** GET /api/services/:slug/checks?hours=24 → raw checks (newest first, max 1000). */
export async function GET(req: Request, ctx: RouteContext<"/api/services/[slug]/checks">) {
  await connection();
  const { slug } = await ctx.params;
  const hours = Math.min(Math.max(Number(new URL(req.url).searchParams.get("hours") ?? 24) || 24, 1), 168);
  const service = await getService(slug);
  if (!service) return Response.json({ error: `Unknown service ${slug}` }, { status: 404 });
  return Response.json({ service: service.slug, hours, checks: await recentChecks(service.id, hours) });
}
