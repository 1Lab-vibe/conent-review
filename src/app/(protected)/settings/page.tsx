import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canViewSettings } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export default async function SettingsPage() {
  const me = await getCurrentUser();
  if (!me || !canViewSettings(me)) redirect("/dashboard");
  const rows = await prisma.appSetting.findMany({ orderBy: { key: "asc" } });
  const pd = await prisma.appSetting.findUnique({ where: { key: "pd_notice" } });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Настройки</h1>
      <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100">
        {pd?.value}
      </p>
      <ul className="rounded-lg border border-zinc-200 bg-white p-4 text-sm dark:border-zinc-800 dark:bg-zinc-950">
        {rows.map((s) => (
          <li key={s.id} className="flex gap-2 border-b border-zinc-100 py-2 last:border-0 dark:border-zinc-900">
            <span className="font-mono text-xs">{s.key}</span>
            <span>{s.value}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-zinc-600">
        Обновление: <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-900">PATCH /api/settings</code> с{" "}
        <code className="rounded bg-zinc-100 px-1 dark:bg-zinc-900">entries: [&#123;key,value&#125;]</code>. Переменные{" "}
        <code>APP_PUBLIC_URL</code>, <code>TELEGRAM_MODE</code> задаются в .env.
      </p>
    </div>
  );
}
