import { connection } from "next/server";
import { getMarket } from "@/lib/db/queries";
import { canonicalJson } from "@/lib/resolution/evaluate";

/**
 * GET /api/markets/:id/evidence → the frozen resolution evidence as canonical
 * JSON. sha256 of this exact body equals the hash in the on-chain memo.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/markets/[id]/evidence">) {
  await connection();
  const { id } = await ctx.params;
  const market = await getMarket(id);
  if (!market) return Response.json({ error: "Market not found" }, { status: 404 });
  if (!market.evidence) return Response.json({ error: "This market has not been resolved yet" }, { status: 404 });
  return new Response(canonicalJson(market.evidence), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `inline; filename="beckora-evidence-${market.id}.json"`,
      "X-Evidence-Hash": market.evidence_hash ?? "",
    },
  });
}
