import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { submissionWhereForUser } from "@/services/submission_service";

export default async function SubmissionsPage() {
  const me = await getCurrentUser();
  if (!me) return null;
  const rows = await prisma.scriptSubmission.findMany({
    where: submissionWhereForUser(me),
    orderBy: { updated_at: "desc" },
    take: 100,
    include: {
      author: { select: { full_name: true, email: true } },
      latest_review_run: true,
    },
  });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Сценарии</h1>
        <Link
          href="/submissions/new"
          className="rounded-md bg-zinc-900 px-3 py-2 text-sm text-white dark:bg-zinc-100 dark:text-black"
        >
          Новый
        </Link>
      </div>
      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
            <tr>
              <th className="p-2">Название</th>
              <th className="p-2">Автор</th>
              <th className="p-2">Статус</th>
              <th className="p-2">Score</th>
              <th className="p-2">Вердикт</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className="border-b border-zinc-100 dark:border-zinc-900">
                <td className="p-2">
                  <Link className="text-blue-600 hover:underline" href={`/submissions/${s.id}`}>
                    {s.title}
                  </Link>
                </td>
                <td className="p-2">{s.author.full_name}</td>
                <td className="p-2">{s.status}</td>
                <td className="p-2">{s.latest_review_run?.overall_score ?? "—"}</td>
                <td className="p-2">{s.latest_review_run?.verdict ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
