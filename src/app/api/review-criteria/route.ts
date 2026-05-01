import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { can, canEditCriteria } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/services/audit_service";

export async function GET() {
  const me = await getCurrentUser();
  if (!me || !can(me, "criteria.read")) return err("forbidden", 403);
  const rows = await prisma.reviewCriterion.findMany({ orderBy: { key: "asc" } });
  return json({ review_criteria: rows });
}

const CreateBody = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  weight: z.number().optional(),
  max_score: z.number(),
  prompt_instruction: z.string().min(1),
  is_active: z.boolean().optional(),
});

export async function POST(req: Request) {
  const me = await getCurrentUser();
  if (!me || !canEditCriteria(me)) return err("forbidden", 403);
  let body: z.infer<typeof CreateBody>;
  try {
    body = CreateBody.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }
  const row = await prisma.reviewCriterion.create({
    data: {
      key: body.key,
      name: body.name,
      description: body.description,
      weight: body.weight ?? 1,
      max_score: body.max_score,
      prompt_instruction: body.prompt_instruction,
      is_active: body.is_active ?? true,
    },
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "criteria_changed",
    target_type: "review_criterion",
    target_id: row.id,
    payload: { key: row.key },
  });
  return json({ review_criterion: row });
}
