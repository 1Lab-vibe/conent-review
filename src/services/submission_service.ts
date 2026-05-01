import type { Prisma, SourceChannel, SubmissionStatus, User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { canSeeAllSubmissions } from "@/lib/rbac";

export async function getDefaultProjectId(): Promise<string> {
  const p = await prisma.project.findFirst({
    where: { is_active: true, name: "default_content_factory" },
  });
  if (p) return p.id;
  const any = await prisma.project.findFirst({ where: { is_active: true } });
  if (!any) throw new Error("No active project in database");
  return any.id;
}

export async function createSubmission(input: {
  author: User;
  title: string;
  brief: string;
  script_text: string;
  source_channel: SourceChannel;
  project_id?: string;
  run_review?: boolean;
}) {
  const maxChars = Number(
    (await prisma.appSetting.findUnique({ where: { key: "max_script_chars" } }))?.value ||
      "50000",
  );
  if (input.script_text.length > maxChars) {
    throw new Error(`script_text exceeds max_script_chars (${maxChars})`);
  }
  const project_id = input.project_id ?? (await getDefaultProjectId());
  return prisma.$transaction(async (tx) => {
    const sub = await tx.scriptSubmission.create({
      data: {
        project_id,
        author_user_id: input.author.id,
        title: input.title,
        brief: input.brief,
        script_text: input.script_text,
        source_channel: input.source_channel,
        status: "submitted",
        submitted_at: new Date(),
      },
    });
    const ver = await tx.scriptVersion.create({
      data: {
        submission_id: sub.id,
        version_number: 1,
        script_text: input.script_text,
        brief: input.brief,
        created_by_user_id: input.author.id,
      },
    });
    await tx.scriptSubmission.update({
      where: { id: sub.id },
      data: { script_text: input.script_text, brief: input.brief },
    });
    return { submission: sub, version: ver };
  });
}

export async function addVersion(input: {
  submission_id: string;
  author: User;
  script_text: string;
  brief: string;
  change_note?: string;
}) {
  const maxChars = Number(
    (await prisma.appSetting.findUnique({ where: { key: "max_script_chars" } }))?.value ||
      "50000",
  );
  if (input.script_text.length > maxChars) {
    throw new Error(`script_text exceeds max_script_chars (${maxChars})`);
  }
  return prisma.$transaction(async (tx) => {
    const sub = await tx.scriptSubmission.findUniqueOrThrow({
      where: { id: input.submission_id },
    });
    if (sub.author_user_id !== input.author.id && input.author.role === "writer") {
      throw new Error("Forbidden");
    }
    const next = sub.current_version + 1;
    const ver = await tx.scriptVersion.create({
      data: {
        submission_id: sub.id,
        version_number: next,
        script_text: input.script_text,
        brief: input.brief,
        change_note: input.change_note,
        created_by_user_id: input.author.id,
      },
    });
    const updated = await tx.scriptSubmission.update({
      where: { id: sub.id },
      data: {
        current_version: next,
        script_text: input.script_text,
        brief: input.brief,
        status: "submitted",
        submitted_at: new Date(),
      },
    });
    return { submission: updated, version: ver };
  });
}

export function submissionWhereForUser(
  user: User,
  extra?: Prisma.ScriptSubmissionWhereInput,
): Prisma.ScriptSubmissionWhereInput {
  const base: Prisma.ScriptSubmissionWhereInput = {
    archived_at: null,
    ...(extra ?? {}),
  };
  if (!canSeeAllSubmissions(user)) {
    return { ...base, author_user_id: user.id };
  }
  return base;
}

export async function updateSubmissionStatus(
  submission_id: string,
  status: SubmissionStatus,
) {
  return prisma.scriptSubmission.update({
    where: { id: submission_id },
    data: { status },
  });
}
