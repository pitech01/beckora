import { connection } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { serviceDb } from "@/lib/db/client";
import { listMarkets } from "@/lib/db/queries";
import type { Service } from "@/lib/db/types";
import { formatUtc } from "@/lib/markets";
import { DEFAULT_RULE, DEMO_RULE } from "@/lib/resolution/rules";
import { createOutageMarket } from "@/lib/solana/resolver";

/** GET /api/markets → all markets with their service. */
export async function GET() {
  await connection();
  return Response.json({ markets: await listMarkets() });
}

const RULES = { standard: DEFAULT_RULE, probes: DEMO_RULE } as const;

const createSchema = z.object({
  serviceSlug: z.string().min(1),
  windowStart: z.string().datetime(),
  windowEnd: z.string().datetime(),
  seedPct: z.number().int().min(1).max(99),
  liquidity: z.number().min(50).max(200),
  rulePreset: z.enum(["standard", "probes"]),
  question: z.string().trim().min(10).max(200).optional(),
});

/** Admin: create a market on pm-AMM with the resolver wallet, then store it. */
export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ") }, { status: 400 });
  }
  const input = parsed.data;
  const start = new Date(input.windowStart);
  const end = new Date(input.windowEnd);
  // A window that starts in the past would let the creator open a market on an outage already seen.
  if (start.getTime() < Date.now() - 2 * 60_000) {
    return Response.json({ error: "The window can't start in the past." }, { status: 400 });
  }

  const res = await serviceDb().from("services").select("*").eq("slug", input.serviceSlug).maybeSingle();
  if (res.error) return Response.json({ error: res.error.message }, { status: 500 });
  if (!res.data) return Response.json({ error: `Unknown service ${input.serviceSlug}` }, { status: 400 });
  const service = res.data as Service;

  const rule = RULES[input.rulePreset];
  if (rule.statusPage && !service.statuspage_url) {
    return Response.json(
      { error: `${service.name} has no status page, so its markets can only use the probes-only rule.` },
      { status: 400 },
    );
  }

  try {
    const market = await createOutageMarket({
      service,
      question:
        input.question ?? `Will ${service.name} have an outage between ${formatUtc(start.toISOString())} and ${formatUtc(end.toISOString())}?`,
      windowStart: start,
      windowEnd: end,
      rule,
      seedBps: input.seedPct * 100,
      liquidityUsdc: input.liquidity,
    });
    return Response.json({ market }, { status: 201 });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : String(err) }, { status: 400 });
  }
}
