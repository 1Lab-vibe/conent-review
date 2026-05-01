import { getCurrentUser } from "@/lib/auth";
import { canViewAudit } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const me = await getCurrentUser();
  if (!me || !canViewAudit(me)) return err("forbidden", 403);
  const url = new URL(req.url);
  const take = Math.min(Number(url.searchParams.get("take") ?? "100") || 100, 500);
  const rows = await prisma.auditLog.findMany({
    orderBy: { created_at: "desc" },
    take,
    include: { actor: { select: { email: true, full_name: true } } },
  });
  return json({ audit_log: rows });
}
