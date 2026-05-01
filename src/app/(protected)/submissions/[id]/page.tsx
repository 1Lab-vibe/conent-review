import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { submissionWhereForUser } from "@/services/submission_service";
import { canOverrideVerdict, canTriggerReview } from "@/lib/rbac";
import { SubmissionActions } from "./SubmissionActions";

export default async function SubmissionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await getCurrentUser();
  if (!me) return null;
  const where = submissionWhereForUser(me, { id });
  const sub = await prisma.scriptSubmission.findFirst({
    where,
    include: {
      author: true,
      versions: { orderBy: { version_number: "desc" } },
      latest_review_run: { include: { scores: { include: { criterion: true } } } },
      comments: { orderBy: { created_at: "desc" }, take: 50 },
    },
  });
  if (!sub) notFound();
  const llm = sub.latest_review_run?.llm_output as Record<string, unknown> | null | undefined;
  const fixes = (llm?.required_fixes as unknown[]) ?? [];
  const risks = (llm?.risk_flags as unknown[]) ?? [];
  const canManual = canOverrideVerdict(me);
  const canReview = canTriggerReview(me, sub.author_user_id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{sub.title}</h1>
        <Link href="/submissions" className="text-sm text-blue-600 hover:underline">
          ← к списку
        </Link>
      </div>
      <div className="grid gap-4 text-sm md:grid-cols-2">
        <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
          <div>
            <span className="text-zinc-500">Автор:</span> {sub.author.full_name} ({sub.author.email})
          </div>
          <div>
            <span className="text-zinc-500">Статус:</span> {sub.status}
          </div>
          <div>
            <span className="text-zinc-500">Версия:</span> {sub.current_version}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
          <div>
            <span className="text-zinc-500">Последний score:</span>{" "}
            {sub.latest_review_run?.overall_score ?? "—"}
          </div>
          <div>
            <span className="text-zinc-500">Вердикт:</span> {sub.latest_review_run?.verdict ?? "—"}
          </div>
        </div>
      </div>
      <section>
        <h2 className="mb-2 text-lg font-medium">Текущий текст</h2>
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg border border-zinc-200 bg-zinc-50 p-4 text-sm dark:border-zinc-800 dark:bg-zinc-900">
          {sub.script_text}
        </pre>
      </section>
      {sub.latest_review_run?.summary && (
        <section>
          <h2 className="mb-2 text-lg font-medium">AI summary</h2>
          <p className="rounded-lg border border-zinc-200 bg-white p-4 text-sm dark:border-zinc-800 dark:bg-zinc-950">
            {sub.latest_review_run.summary}
          </p>
        </section>
      )}
      {sub.latest_review_run && sub.latest_review_run.scores.length > 0 && (
        <section>
          <h2 className="mb-2 text-lg font-medium">Критерии</h2>
          <ul className="space-y-2">
            {sub.latest_review_run.scores.map((s) => (
              <li key={s.id} className="rounded-lg border border-zinc-200 bg-white p-3 text-sm dark:border-zinc-800 dark:bg-zinc-950">
                <div className="font-medium">
                  {s.criterion.name}: {s.score} / {s.max_score}
                </div>
                {s.comment && <div className="text-zinc-600">{s.comment}</div>}
              </li>
            ))}
          </ul>
        </section>
      )}
      {(fixes.length > 0 || risks.length > 0) && (
        <section className="grid gap-4 md:grid-cols-2">
          {fixes.length > 0 && (
            <div>
              <h3 className="mb-2 font-medium">Required fixes</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {fixes.map((f: unknown, i: number) => (
                  <li key={i}>{JSON.stringify(f)}</li>
                ))}
              </ul>
            </div>
          )}
          {risks.length > 0 && (
            <div>
              <h3 className="mb-2 font-medium">Risk flags</h3>
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {risks.map((f: unknown, i: number) => (
                  <li key={i}>{JSON.stringify(f)}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
      <section>
        <h2 className="mb-2 text-lg font-medium">Комментарии</h2>
        <ul className="space-y-2">
          {sub.comments.map((c) => (
            <li key={c.id} className="rounded-lg border border-zinc-200 bg-white p-3 text-sm dark:border-zinc-800 dark:bg-zinc-950">
              <span className="text-zinc-500">{c.comment_type}</span> — {c.comment_text}
            </li>
          ))}
        </ul>
      </section>
      <SubmissionActions submissionId={sub.id} canManual={canManual} canReview={canReview} />
    </div>
  );
}
