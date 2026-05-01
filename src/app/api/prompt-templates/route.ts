import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { can, canEditPrompts } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/services/audit_service";

export async function GET() {
  const me = await getCurrentUser();
  if (!me || !can(me, "prompts.read")) return err("forbidden", 403);
  const rows = await prisma.promptTemplate.findMany({ orderBy: { key: "asc" } });
  return json({ prompt_templates: rows });
}

const CreateBody = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  system_prompt: z.string().min(1),
  user_prompt_template: z.string().min(1),
  model_name: z.string().min(1),
  temperature: z.number().optional(),
  response_format: z.string().optional(),
  is_active: z.boolean().optional(),
});

export async function POST(req: Request) {
  const me = await getCurrentUser();
  if (!me || !canEditPrompts(me)) return err("forbidden", 403);
  let body: z.infer<typeof CreateBody>;
  try {
    body = CreateBody.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }
  const row = await prisma.promptTemplate.create({
    data: {
      key: body.key,
      name: body.name,
      system_prompt: body.system_prompt,
      user_prompt_template: body.user_prompt_template,
      model_name: body.model_name,
      temperature: body.temperature ?? 0.3,
      response_format: body.response_format ?? "json_object",
      is_active: body.is_active ?? true,
    },
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "prompt_changed",
    target_type: "prompt_template",
    target_id: row.id,
  });
  return json({ prompt_template: row });
}
