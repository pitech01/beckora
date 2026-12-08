import { connection } from "next/server";
import { getMarket } from "@/lib/db/queries";

/** GET /api/markets/:id → one market with its service. */
export async function GET(_req: Request, ctx: RouteContext<"/api/markets/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const market = await getMarket(id);
  if (!market) return Response.json({ error: "Market not found" }, { status: 404 });
  return Response.json({ market });
}
