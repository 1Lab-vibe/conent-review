"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      message?: string;
    };
    setLoading(false);
    if (!res.ok) {
      if (res.status === 503 && data.error === "database_unavailable") {
        setError(
          data.message ??
            "База данных недоступна. Убедитесь, что PostgreSQL запущен и DATABASE_URL в .env указывает на него (обычный postgresql://..., не обязательно prisma+).",
        );
        return;
      }
      if (res.status === 429) {
        setError("Слишком много попыток входа. Подождите минуту.");
        return;
      }
      setError("Неверный email или пароль");
      return;
    }
    router.push("/dashboard");
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 dark:bg-black">
      <form
        onSubmit={onSubmit}
        className="w-full max-w-md space-y-4 rounded-xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
      >
        <h1 className="text-xl font-semibold">A1 Reviewer — вход</h1>
        <label className="block text-sm">
          <span className="text-zinc-600">Email</span>
          <input
            className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            type="email"
            autoComplete="username"
            required
          />
        </label>
        <label className="block text-sm">
          <span className="text-zinc-600">Пароль</span>
          <input
            className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-md bg-zinc-900 py-2 text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-black"
        >
          {loading ? "Вход…" : "Войти"}
        </button>
        <p className="text-xs text-zinc-500">
          После первого запуска используйте учётку из seed (см. README) или переменные ADMIN_EMAIL / ADMIN_PASSWORD.
        </p>
      </form>
    </div>
  );
}
