import { getCurrentUser } from "@/lib/auth";
import { canTriggerReview } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { createAndRunReview } from "@/services/review_service";
import { writeAudit } from "@/services/audit_service";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return err("unauthorized", 401);
  const { id } = await ctx.params;
  const prev = await prisma.reviewRun.findUnique({
    where: { id },
    include: { submission: true },
  });
  if (!prev) return err("not_found", 404);
  if (!canTriggerReview(me, prev.submission.author_user_id)) return err("forbidden", 403);
  const run = await createAndRunReview({
    submission_id: prev.submission_id,
    script_version_id: prev.script_version_id,
    actor: me,
    actor_type: "user",
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "review_retry",
    target_type: "review_run",
    target_id: run.id,
    payload: { previous_run_id: id },
  });
  return json({ review_run: run });
}
