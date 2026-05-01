import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { canOverrideVerdict } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { submissionWhereForUser } from "@/services/submission_service";
import { writeAudit } from "@/services/audit_service";

const Body = z.object({
  comment_text: z.string().min(1),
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
  const isEditor = canOverrideVerdict(me);
  if (!isEditor && exists.author_user_id !== me.id) return err("forbidden", 403);
  if (!isEditor && exists.author_user_id === me.id) {
    // writers can add comment? TZ: editor leaves comments - allow writer read only
    return err("forbidden", 403);
  }
  const c = await prisma.reviewComment.create({
    data: {
      submission_id: id,
      author_user_id: me.id,
      comment_type: "manual",
      comment_text: body.comment_text,
    },
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "manual_comment",
    target_type: "script_submission",
    target_id: id,
  });
  return json({ comment: c });
}
