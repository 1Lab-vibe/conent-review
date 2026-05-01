import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { submissionWhereForUser } from "@/services/submission_service";

export default async function DashboardPage() {
  const me = await getCurrentUser();
  if (!me) return null;
  const base = submissionWhereForUser(me);
  const [total, reviewing, approved, needs, manual, runs] = await Promise.all([
    prisma.scriptSubmission.count({ where: base }),
    prisma.scriptSubmission.count({ where: { ...base, status: "reviewing" } }),
    prisma.scriptSubmission.count({ where: { ...base, status: "approved" } }),
    prisma.scriptSubmission.count({ where: { ...base, status: "needs_revision" } }),
    prisma.scriptSubmission.count({ where: { ...base, status: "manual_review" } }),
    prisma.reviewRun.findMany({
      where: { submission: base },
      orderBy: { created_at: "desc" },
      take: 10,
      include: { submission: { select: { id: true, title: true, status: true } } },
    }),
  ]);
  const avg = await prisma.reviewRun.aggregate({
    where: { status: "completed", submission: base },
    _avg: { overall_score: true },
  });
  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold">Дашборд</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat label="Всего сценариев" value={total} />
        <Stat label="На проверке" value={reviewing} />
        <Stat label="Одобрено" value={approved} />
        <Stat label="На доработке" value={needs} />
        <Stat label="Ручная проверка" value={manual} />
        <Stat label="Средний score" value={avg._avg.overall_score?.toFixed(1) ?? "—"} />
      </div>
      <section>
        <h2 className="mb-2 text-lg font-medium">Последние проверки</h2>
        <ul className="divide-y rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
          {runs.length === 0 && <li className="p-3 text-zinc-500">Пока нет проверок</li>}
          {runs.map((r) => (
            <li key={r.id} className="flex flex-wrap gap-2 p-3 text-sm">
              <a className="text-blue-600 hover:underline" href={`/submissions/${r.submission_id}`}>
                {r.submission.title}
              </a>
              <span className="text-zinc-500">{r.status}</span>
              {r.overall_score != null && <span>score: {r.overall_score}</span>}
              {r.verdict && <span>вердикт: {r.verdict}</span>}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="text-sm text-zinc-500">{label}</div>
      <div className="text-2xl font-semibold">{value}</div>
    </div>
  );
}
