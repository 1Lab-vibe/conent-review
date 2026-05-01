import { getCurrentUser } from "@/lib/auth";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { submissionWhereForUser } from "@/services/submission_service";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return err("unauthorized", 401);
  const { id } = await ctx.params;
  const run = await prisma.reviewRun.findUnique({
    where: { id },
    include: {
      submission: true,
      scores: { include: { criterion: true } },
    },
  });
  if (!run) return err("not_found", 404);
  const where = submissionWhereForUser(me, { id: run.submission_id });
  const ok = await prisma.scriptSubmission.findFirst({ where });
  if (!ok) return err("forbidden", 403);
  return json({ review_run: run });
}
