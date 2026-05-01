import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canViewAudit } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export default async function AuditPage() {
  const me = await getCurrentUser();
  if (!me || !canViewAudit(me)) redirect("/dashboard");
  const rows = await prisma.auditLog.findMany({
    orderBy: { created_at: "desc" },
    take: 200,
    include: { actor: { select: { email: true } } },
  });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Audit log</h1>
      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <table className="min-w-full text-left text-xs">
          <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
            <tr>
              <th className="p-2">time</th>
              <th className="p-2">action</th>
              <th className="p-2">actor</th>
              <th className="p-2">target</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-zinc-100 dark:border-zinc-900">
                <td className="p-2 whitespace-nowrap">{r.created_at.toISOString()}</td>
                <td className="p-2">{r.action}</td>
                <td className="p-2">{r.actor?.email ?? r.actor_type}</td>
                <td className="p-2">
                  {r.target_type} {r.target_id}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
