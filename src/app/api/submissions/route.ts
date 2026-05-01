import { z } from "zod";
import { SourceChannel } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { createSubmission, getDefaultProjectId, submissionWhereForUser } from "@/services/submission_service";
import { createAndRunReview } from "@/services/review_service";
import { writeAudit } from "@/services/audit_service";

const ListQuery = z.object({
  status: z.string().optional(),
  author_user_id: z.string().optional(),
  project_id: z.string().optional(),
  verdict: z.enum(["approved", "needs_revision", "manual_review", "rejected"]).optional(),
});

export async function GET(req: Request) {
  const me = await getCurrentUser();
  if (!me) return err("unauthorized", 401);
  const url = new URL(req.url);
  const q = ListQuery.safeParse({
    status: url.searchParams.get("status") ?? undefined,
    author_user_id: url.searchParams.get("author_user_id") ?? undefined,
    project_id: url.searchParams.get("project_id") ?? undefined,
    verdict: url.searchParams.get("verdict") ?? undefined,
  });
  if (!q.success) return err("invalid_query", 400);
  const where = submissionWhereForUser(me, {
    ...(q.data.status ? { status: q.data.status as never } : {}),
    ...(q.data.author_user_id ? { author_user_id: q.data.author_user_id } : {}),
    ...(q.data.project_id ? { project_id: q.data.project_id } : {}),
    ...(q.data.verdict
      ? {
          latest_review_run: {
            is: { verdict: q.data.verdict },
          },
        }
      : {}),
  });
  const rows = await prisma.scriptSubmission.findMany({
    where,
    orderBy: { updated_at: "desc" },
    take: 200,
    include: {
      author: { select: { id: true, full_name: true, email: true } },
      latest_review_run: true,
    },
  });
  return json({ submissions: rows });
}

const CreateBody = z.object({
  title: z.string().min(1),
  brief: z.string().min(1),
  script_text: z.string().min(1),
  project_id: z.string().optional(),
  run_review: z.boolean().optional(),
});

export async function POST(req: Request) {
  const me = await getCurrentUser();
  if (!me) return err("unauthorized", 401);
  let body: z.infer<typeof CreateBody>;
  try {
    body = CreateBody.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }
  const project_id = body.project_id ?? (await getDefaultProjectId());
  const { submission, version } = await createSubmission({
    author: me,
    title: body.title,
    brief: body.brief,
    script_text: body.script_text,
    source_channel: SourceChannel.web,
    project_id,
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "submission_created",
    target_type: "script_submission",
    target_id: submission.id,
  });
  if (body.run_review) {
    await createAndRunReview({
      submission_id: submission.id,
      script_version_id: version.id,
      actor: me,
      actor_type: "user",
    });
  }
  const full = await prisma.scriptSubmission.findUniqueOrThrow({
    where: { id: submission.id },
    include: { latest_review_run: true },
  });
  return json({ submission: full });
}
