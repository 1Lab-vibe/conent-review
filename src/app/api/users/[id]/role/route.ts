import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { canChangeRoles } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/services/audit_service";
import type { UserRole } from "@prisma/client";

const Body = z.object({
  role: z.enum(["owner", "admin", "editor", "writer", "viewer"]),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me || !canChangeRoles(me)) return err("forbidden", 403);
  const { id } = await ctx.params;
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }
  if (me.role === "admin" && (body.role === "owner" || body.role === "admin")) {
    return err("forbidden_role", 403);
  }
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return err("not_found", 404);
  if (me.role === "admin" && target.role === "owner") return err("forbidden", 403);
  const user = await prisma.user.update({
    where: { id },
    data: { role: body.role as UserRole },
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "role_changed",
    target_type: "user",
    target_id: id,
    payload: { role: user.role },
  });
  return json({ user: { id: user.id, role: user.role } });
}
