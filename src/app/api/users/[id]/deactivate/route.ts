import { getCurrentUser } from "@/lib/auth";
import { canManageUsers } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/services/audit_service";

export async function PATCH(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me || !canManageUsers(me)) return err("forbidden", 403);
  const { id } = await ctx.params;
  if (id === me.id) return err("cannot_deactivate_self", 400);
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return err("not_found", 404);
  if (me.role === "admin" && target.role === "owner") return err("forbidden", 403);
  const user = await prisma.user.update({
    where: { id },
    data: { is_active: false },
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "user_deactivated",
    target_type: "user",
    target_id: id,
  });
  return json({ user: { id: user.id, is_active: user.is_active } });
}
