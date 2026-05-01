import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { canViewPrompts } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";

export default async function PromptsPage() {
  const me = await getCurrentUser();
  if (!me || !canViewPrompts(me)) redirect("/dashboard");
  const rows = await prisma.promptTemplate.findMany({ orderBy: { key: "asc" } });
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Prompt templates</h1>
      <ul className="space-y-3">
        {rows.map((p) => (
          <li key={p.id} className="rounded-lg border border-zinc-200 bg-white p-4 text-sm dark:border-zinc-800 dark:bg-zinc-950">
            <div className="font-medium">
              {p.key} — {p.name}
            </div>
            <div className="text-zinc-500">model: {p.model_name}</div>
            <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap text-xs">{p.system_prompt.slice(0, 400)}…</pre>
          </li>
        ))}
      </ul>
    </div>
  );
}
