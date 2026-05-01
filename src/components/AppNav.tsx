import Link from "next/link";
import type { UserRole } from "@prisma/client";
import { LogoutButton } from "./LogoutButton";

export function AppNav(props: { role: UserRole }) {
  const { role } = props;
  const links: { href: string; label: string; roles?: UserRole[] }[] = [
    { href: "/dashboard", label: "Дашборд" },
    { href: "/submissions", label: "Сценарии" },
    { href: "/submissions/new", label: "Новый сценарий" },
    {
      href: "/criteria",
      label: "Критерии",
      roles: ["owner", "admin"],
    },
    {
      href: "/prompts",
      label: "Промпты",
      roles: ["owner", "admin"],
    },
    {
      href: "/users",
      label: "Пользователи",
      roles: ["owner", "admin"],
    },
    {
      href: "/settings",
      label: "Настройки",
      roles: ["owner", "admin"],
    },
    {
      href: "/audit",
      label: "Audit",
      roles: ["owner", "admin"],
    },
  ];
  const visible = links.filter((l) => !l.roles || l.roles.includes(role));
  return (
    <nav className="flex flex-wrap gap-3 border-b border-zinc-200 bg-white px-4 py-3 text-sm dark:border-zinc-800 dark:bg-zinc-950">
      <span className="font-semibold text-zinc-900 dark:text-zinc-100">A1 Reviewer</span>
      {visible.map((l) => (
        <Link
          key={l.href}
          href={l.href}
          className="text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          {l.label}
        </Link>
      ))}
      <span className="ml-auto">
        <LogoutButton />
      </span>
    </nav>
  );
}
