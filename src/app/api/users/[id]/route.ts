import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { canManageUsers } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/services/audit_service";

const PatchBody = z.object({
  full_name: z.string().min(1).optional(),
  is_active: z.boolean().optional(),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me || !canManageUsers(me)) return err("forbidden", 403);
  const { id } = await ctx.params;
  let body: z.infer<typeof PatchBody>;
  try {
    body = PatchBody.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }
  const target = await prisma.user.findUnique({ where: { id } });
  if (!target) return err("not_found", 404);
  if (me.role === "admin" && (target.role === "owner" || target.id === me.id)) {
    return err("forbidden", 403);
  }
  const user = await prisma.user.update({
    where: { id },
    data: {
      full_name: body.full_name ?? undefined,
      is_active: body.is_active ?? undefined,
    },
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "user_updated",
    target_type: "user",
    target_id: id,
    payload: body,
  });
  return json({
    user: {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
      is_active: user.is_active,
    },
  });
}
