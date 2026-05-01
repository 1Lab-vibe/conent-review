import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { submissionWhereForUser } from "@/services/submission_service";
import { addVersion } from "@/services/submission_service";
import { writeAudit } from "@/services/audit_service";

const Body = z.object({
  script_text: z.string().min(1),
  brief: z.string().min(1),
  change_note: z.string().optional(),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return err("unauthorized", 401);
  const { id } = await ctx.params;
  const where = submissionWhereForUser(me, { id });
  const exists = await prisma.scriptSubmission.findFirst({ where });
  if (!exists) return err("not_found", 404);
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }
  const { submission, version } = await addVersion({
    submission_id: id,
    author: me,
    script_text: body.script_text,
    brief: body.brief,
    change_note: body.change_note,
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "submission_new_version",
    target_type: "script_submission",
    target_id: id,
    payload: { version_number: version.version_number },
  });
  return json({ submission, version });
}
