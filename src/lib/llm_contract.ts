import { z } from "zod";

const verdictEnum = z.enum(["approved", "needs_revision", "manual_review", "rejected"]);
const confidenceEnum = z.enum(["high", "medium", "low"]);
const riskSeverity = z.enum(["high", "medium", "low"]);
const riskType = z.enum(["factual", "legal", "brand", "production", "logic", "other"]);
const fixPriority = z.enum(["high", "medium", "low"]);

export const LlmReviewSchema = z.object({
  final_response: z.object({
    summary: z.string(),
    verdict_explanation: z.string(),
  }),
  verdict: verdictEnum,
  overall_score: z.number(),
  confidence: confidenceEnum,
  criteria_scores: z.array(
    z.object({
      criterion_key: z.string(),
      score: z.number(),
      max_score: z.number(),
      comment: z.string(),
      evidence: z.string(),
    }),
  ),
  required_fixes: z.array(
    z.object({
      priority: fixPriority,
      issue: z.string(),
      recommendation: z.string(),
    }),
  ),
  risk_flags: z.array(
    z.object({
      risk_type: riskType,
      severity: riskSeverity,
      description: z.string(),
    }),
  ),
  positive_notes: z.array(z.string()),
  manual_review_reasons: z.array(z.string()),
});

export type LlmReviewResult = z.infer<typeof LlmReviewSchema>;
