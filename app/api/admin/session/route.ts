import { requireAdmin } from "@/lib/admin";

/** Admin: checks the x-admin-secret header so the admin page can unlock. */
export async function POST(req: Request) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  return Response.json({ ok: true });
}
