import { getCurrentUser } from "@/lib/auth";
import { canTriggerReview } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { submissionWhereForUser } from "@/services/submission_service";
import { createAndRunReview } from "@/services/review_service";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return err("unauthorized", 401);
  const { id } = await ctx.params;
  const where = submissionWhereForUser(me, { id });
  const sub = await prisma.scriptSubmission.findFirst({
    where,
    include: { versions: { orderBy: { version_number: "desc" }, take: 1 } },
  });
  if (!sub) return err("not_found", 404);
  if (!canTriggerReview(me, sub.author_user_id)) return err("forbidden", 403);
  const v = sub.versions[0];
  if (!v) return err("no_version", 400);
  const run = await createAndRunReview({
    submission_id: sub.id,
    script_version_id: v.id,
    actor: me,
    actor_type: "user",
  });
  return json({ review_run: run });
}
