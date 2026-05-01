import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { canEditPrompts } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/services/audit_service";

const PatchBody = z.object({
  name: z.string().optional(),
  system_prompt: z.string().optional(),
  user_prompt_template: z.string().optional(),
  model_name: z.string().optional(),
  temperature: z.number().optional(),
  response_format: z.string().optional(),
  is_active: z.boolean().optional(),
});

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me || !canEditPrompts(me)) return err("forbidden", 403);
  const { id } = await ctx.params;
  let body: z.infer<typeof PatchBody>;
  try {
    body = PatchBody.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }
  const row = await prisma.promptTemplate.update({
    where: { id },
    data: body,
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "prompt_changed",
    target_type: "prompt_template",
    target_id: id,
  });
  return json({ prompt_template: row });
}
