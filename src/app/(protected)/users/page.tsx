import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canManageUsers } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export default async function UsersPage() {
  const me = await getCurrentUser();
  if (!me || !canManageUsers(me)) redirect("/dashboard");
  const rows = await prisma.user.findMany({ orderBy: { created_at: "desc" } });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Пользователи</h1>
      <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900">
            <tr>
              <th className="p-2">email</th>
              <th className="p-2">name</th>
              <th className="p-2">role</th>
              <th className="p-2">active</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((u) => (
              <tr key={u.id} className="border-b border-zinc-100 dark:border-zinc-900">
                <td className="p-2">{u.email}</td>
                <td className="p-2">{u.full_name}</td>
                <td className="p-2">{u.role}</td>
                <td className="p-2">{u.is_active ? "yes" : "no"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm text-zinc-600">
        Создание пользователей: <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-900">POST /api/users</code> или seed.
      </p>
    </div>
  );
}
