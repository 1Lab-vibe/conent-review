import type { User, Verdict } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { LlmReviewSchema, type LlmReviewResult } from "@/lib/llm_contract";
import { getAppSettingsMap, getNumericSetting } from "@/services/app_settings_service";
import { run_json_completion } from "@/services/ai_provider_service";
import { writeAudit } from "@/services/audit_service";

function interpolate(template: string, vars: Record<string, string>) {
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{{${k}}}`).join(v);
  }
  return out;
}

function computeFinalVerdict(
  parsed: LlmReviewResult,
  thresholds: { approved: number; needs_revision: number },
): Verdict {
  if (parsed.confidence === "low") return "manual_review";
  const high = parsed.risk_flags.some((r) => r.severity === "high");
  const s = parsed.overall_score;
  let v: Verdict;
  if (s >= thresholds.approved) v = "approved";
  else if (s >= thresholds.needs_revision) v = "needs_revision";
  else v = "rejected";
  if (v === "approved" && high) return "manual_review";
  return v;
}

function mapVerdictToSubmissionStatus(v: Verdict) {
  switch (v) {
    case "approved":
      return "approved" as const;
    case "needs_revision":
      return "needs_revision" as const;
    case "manual_review":
      return "manual_review" as const;
    case "rejected":
      return "rejected" as const;
  }
}

export async function createAndRunReview(input: {
  submission_id: string;
  script_version_id: string;
  actor: User | null;
  actor_type: "user" | "system" | "ai" | "telegram_user";
}) {
  const settings = await getAppSettingsMap();
  const model =
    settings.openai_model || process.env.OPENAI_MODEL || "gpt-4o-mini";
  const thApproved = await getNumericSetting("default_verdict_threshold_approved", 80);
  const thNeeds = await getNumericSetting("default_verdict_threshold_needs_revision", 55);

  const submission = await prisma.scriptSubmission.findUniqueOrThrow({
    where: { id: input.submission_id },
    include: { project: true },
  });
  const version = await prisma.scriptVersion.findUniqueOrThrow({
    where: { id: input.script_version_id },
  });
  const criteria = await prisma.reviewCriterion.findMany({
    where: { is_active: true },
    orderBy: { key: "asc" },
  });
  const tmpl = await prisma.promptTemplate.findFirst({
    where: { key: "script_review_v1", is_active: true },
  });
  if (!tmpl) throw new Error("Active prompt template script_review_v1 not found");

  const criteria_json = JSON.stringify(
    criteria.map((c) => ({
      key: c.key,
      name: c.name,
      description: c.description,
      weight: c.weight,
      max_score: c.max_score,
      prompt_instruction: c.prompt_instruction,
    })),
  );
  const thresholds_json = JSON.stringify({
    approved: thApproved,
    needs_revision: thNeeds,
  });
  const project_context = JSON.stringify({
    project_name: submission.project.name,
  });

  const llm_input = {
    brief: version.brief,
    script_text: version.script_text,
    criteria_json,
    project_context,
    thresholds: { approved: thApproved, needs_revision: thNeeds },
  };

  const user_prompt = interpolate(tmpl.user_prompt_template, {
    brief: version.brief,
    script_text: version.script_text,
    criteria_json,
    project_context,
    thresholds_json,
  });

  const run = await prisma.reviewRun.create({
    data: {
      submission_id: submission.id,
      script_version_id: version.id,
      status: "running",
      model_provider: "openai",
      model_name: tmpl.model_name || model,
      llm_input: llm_input as object,
      created_by_user_id: input.actor?.id,
    },
  });

  await prisma.scriptSubmission.update({
    where: { id: submission.id },
    data: { status: "reviewing" },
  });

  await writeAudit({
    actor_user_id: input.actor?.id,
    actor_type: input.actor_type === "telegram_user" ? "telegram_user" : "user",
    action: "review_started",
    target_type: "review_run",
    target_id: run.id,
    payload: { submission_id: submission.id },
  });

  let raw: string;
  try {
    raw = await run_json_completion({
      model_name: tmpl.model_name || model,
      system_prompt: tmpl.system_prompt,
      user_prompt,
      temperature: tmpl.temperature,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "openai_error";
    await prisma.reviewRun.update({
      where: { id: run.id },
      data: {
        status: "failed",
        error_message: msg,
        completed_at: new Date(),
      },
    });
    await prisma.scriptSubmission.update({
      where: { id: submission.id },
      data: { status: "manual_review", latest_review_run_id: run.id },
    });
    await writeAudit({
      actor_user_id: input.actor?.id,
      actor_type: "system",
      action: "review_completed",
      target_type: "review_run",
      target_id: run.id,
      payload: { error: msg },
    });
    return prisma.reviewRun.findUniqueOrThrow({ where: { id: run.id } });
  }

  let parsed: LlmReviewResult | null = null;
  let error_message: string | null = null;
  try {
    const json = JSON.parse(raw) as unknown;
    const z = LlmReviewSchema.safeParse(json);
    if (!z.success) {
      error_message = z.error.message;
    } else {
      parsed = z.data;
    }
  } catch (e) {
    error_message = e instanceof Error ? e.message : "invalid_json";
  }

  if (!parsed) {
    await prisma.reviewRun.update({
      where: { id: run.id },
      data: {
        status: "completed",
        verdict: "manual_review",
        summary: "Invalid LLM JSON — routed to manual_review",
        llm_output: { raw } as object,
        error_message,
        completed_at: new Date(),
      },
    });
    await prisma.scriptSubmission.update({
      where: { id: submission.id },
      data: { status: "manual_review", latest_review_run_id: run.id },
    });
    await writeAudit({
      actor_user_id: input.actor?.id,
      actor_type: "ai",
      action: "review_completed",
      target_type: "review_run",
      target_id: run.id,
      payload: { invalid_json: true },
    });
    return prisma.reviewRun.findUniqueOrThrow({ where: { id: run.id } });
  }

  const verdict = computeFinalVerdict(parsed, {
    approved: thApproved,
    needs_revision: thNeeds,
  });
  const submissionStatus = mapVerdictToSubmissionStatus(verdict);

  await prisma.reviewRun.update({
    where: { id: run.id },
    data: {
      status: "completed",
      overall_score: parsed.overall_score,
      verdict,
      summary: parsed.final_response.summary,
      llm_output: parsed as object,
      completed_at: new Date(),
    },
  });

  const critByKey = new Map(criteria.map((c) => [c.key, c]));
  for (const cs of parsed.criteria_scores) {
    const c = critByKey.get(cs.criterion_key);
    if (!c) continue;
    await prisma.reviewScore.create({
      data: {
        review_run_id: run.id,
        criterion_id: c.id,
        score: cs.score,
        max_score: cs.max_score,
        weight: c.weight,
        comment: cs.comment,
        evidence: cs.evidence,
      },
    });
  }

  await prisma.reviewComment.create({
    data: {
      submission_id: submission.id,
      review_run_id: run.id,
      author_user_id: null,
      comment_type: "ai",
      comment_text: `${parsed.final_response.summary}\n\n${parsed.final_response.verdict_explanation}`,
    },
  });

  await prisma.scriptSubmission.update({
    where: { id: submission.id },
    data: {
      status: submissionStatus,
      latest_review_run_id: run.id,
    },
  });

  await writeAudit({
    actor_user_id: input.actor?.id,
    actor_type: "ai",
    action: "review_completed",
    target_type: "review_run",
    target_id: run.id,
    payload: { verdict, overall_score: parsed.overall_score },
  });

  return prisma.reviewRun.findUniqueOrThrow({
    where: { id: run.id },
    include: { scores: { include: { criterion: true } } },
  });
}

export async function manualVerdict(input: {
  submission_id: string;
  verdict: Verdict;
  actor: User;
  note?: string;
}) {
  const submissionStatus = mapVerdictToSubmissionStatus(input.verdict);
  const sub = await prisma.scriptSubmission.update({
    where: { id: input.submission_id },
    data: { status: submissionStatus },
  });
  if (input.note) {
    await prisma.reviewComment.create({
      data: {
        submission_id: input.submission_id,
        review_run_id: null,
        author_user_id: input.actor.id,
        comment_type: "manual",
        comment_text: input.note,
      },
    });
  }
  await writeAudit({
    actor_user_id: input.actor.id,
    actor_type: "user",
    action: "verdict_changed",
    target_type: "script_submission",
    target_id: input.submission_id,
    payload: { verdict: input.verdict },
  });
  return sub;
}
