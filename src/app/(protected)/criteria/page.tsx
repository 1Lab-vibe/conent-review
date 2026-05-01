import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canEditCriteria } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export default async function CriteriaPage() {
  const me = await getCurrentUser();
  if (!me || !canEditCriteria(me)) redirect("/dashboard");
  const rows = await prisma.reviewCriterion.findMany({ orderBy: { key: "asc" } });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Критерии оценки</h1>
      <p className="text-sm text-zinc-600">Изменения применяются к следующим AI-проверкам.</p>
      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
            <tr>
              <th className="p-2">key</th>
              <th className="p-2">name</th>
              <th className="p-2">weight</th>
              <th className="p-2">max</th>
              <th className="p-2">active</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-zinc-100 dark:border-zinc-900">
                <td className="p-2 font-mono text-xs">{r.key}</td>
                <td className="p-2">{r.name}</td>
                <td className="p-2">{r.weight}</td>
                <td className="p-2">{r.max_score}</td>
                <td className="p-2">{r.is_active ? "yes" : "no"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
