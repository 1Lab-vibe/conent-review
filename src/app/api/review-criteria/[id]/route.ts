import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { canEditCriteria } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/services/audit_service";

const PatchBody = z.object({
  name: z.string().min(1).optional(),
  description: z.string().min(1).optional(),
  weight: z.number().optional(),
  max_score: z.number().optional(),
  prompt_instruction: z.string().min(1).optional(),
  is_active: z.boolean().optional(),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me || !canEditCriteria(me)) return err("forbidden", 403);
  const { id } = await ctx.params;
  let body: z.infer<typeof PatchBody>;
  try {
    body = PatchBody.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }
  const data = Object.fromEntries(
    Object.entries(body).filter(([, v]) => v !== undefined),
  ) as Record<string, unknown>;
  const row = await prisma.reviewCriterion.update({
    where: { id },
    data,
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "criteria_changed",
    target_type: "review_criterion",
    target_id: id,
  });
  return json({ review_criterion: row });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me || !canEditCriteria(me)) return err("forbidden", 403);
  const { id } = await ctx.params;
  await prisma.reviewCriterion.delete({ where: { id } });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "criteria_deleted",
    target_type: "review_criterion",
    target_id: id,
  });
  return json({ ok: true });
}
