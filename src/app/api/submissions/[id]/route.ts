import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { canSeeAllSubmissions } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { submissionWhereForUser } from "@/services/submission_service";
import { writeAudit } from "@/services/audit_service";

const PatchBody = z.object({
  title: z.string().min(1).optional(),
  archived: z.boolean().optional(),
});

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return err("unauthorized", 401);
  const { id } = await ctx.params;
  const where = submissionWhereForUser(me, { id });
  const sub = await prisma.scriptSubmission.findFirst({
    where,
    include: {
      author: { select: { id: true, email: true, full_name: true } },
      versions: { orderBy: { version_number: "desc" } },
      latest_review_run: { include: { scores: { include: { criterion: true } } } },
      comments: { orderBy: { created_at: "desc" }, take: 100 },
    },
  });
  if (!sub) return err("not_found", 404);
  return json({ submission: sub });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return err("unauthorized", 401);
  const { id } = await ctx.params;
  const where = submissionWhereForUser(me, { id });
  const exists = await prisma.scriptSubmission.findFirst({ where });
  if (!exists) return err("not_found", 404);
  let body: z.infer<typeof PatchBody>;
  try {
    body = PatchBody.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }
  if (body.archived !== undefined && !canSeeAllSubmissions(me) && exists.author_user_id !== me.id) {
    return err("forbidden", 403);
  }
  const sub = await prisma.scriptSubmission.update({
    where: { id },
    data: {
      title: body.title ?? undefined,
      archived_at: body.archived === true ? new Date() : body.archived === false ? null : undefined,
    },
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "submission_updated",
    target_type: "script_submission",
    target_id: id,
    payload: body,
  });
  return json({ submission: sub });
}
