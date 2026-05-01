import { z } from "zod";
import type { Verdict } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { canOverrideVerdict } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { submissionWhereForUser } from "@/services/submission_service";
import { manualVerdict } from "@/services/review_service";

const Body = z.object({
  verdict: z.enum(["approved", "needs_revision", "manual_review", "rejected"]),
  note: z.string().optional(),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getCurrentUser();
  if (!me) return err("unauthorized", 401);
  if (!canOverrideVerdict(me)) return err("forbidden", 403);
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
  const sub = await manualVerdict({
    submission_id: id,
    verdict: body.verdict as Verdict,
    actor: me,
    note: body.note,
  });
  return json({ submission: sub });
}
