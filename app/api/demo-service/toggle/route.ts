import { z } from "zod";
import { requireAdmin } from "@/lib/admin";
import { serviceDb } from "@/lib/db/client";
import { setDemoServiceUp } from "@/lib/db/queries";

const bodySchema = z.object({ up: z.boolean() });

/** Admin: set the demo service UP or DOWN. Body: { up: boolean } */
export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Body must be { up: boolean }" }, { status: 400 });
  await setDemoServiceUp(serviceDb(), parsed.data.up);
  return Response.json({ up: parsed.data.up });
}
