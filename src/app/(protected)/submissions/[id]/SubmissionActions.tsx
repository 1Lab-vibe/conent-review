"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Verdict = "approved" | "needs_revision" | "manual_review" | "rejected";

export function SubmissionActions(props: {
  submissionId: string;
  canManual: boolean;
  canReview: boolean;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function manual(verdict: Verdict) {
    setBusy(true);
    await fetch(`/api/submissions/${props.submissionId}/manual-verdict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ verdict, note: note || undefined }),
    });
    setBusy(false);
    router.refresh();
  }

  async function runReview() {
    setBusy(true);
    await fetch(`/api/submissions/${props.submissionId}/run-review`, {
      method: "POST",
      credentials: "include",
    });
    setBusy(false);
    router.refresh();
  }

  async function addComment() {
    if (!note.trim()) return;
    setBusy(true);
    await fetch(`/api/submissions/${props.submissionId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ comment_text: note }),
    });
    setNote("");
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="space-y-4 rounded-lg border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <h2 className="text-lg font-medium">Действия</h2>
      <div className="flex flex-wrap gap-2">
        {props.canReview && (
          <button
            type="button"
            disabled={busy}
            onClick={runReview}
            className="rounded-md border border-zinc-300 px-3 py-1 text-sm dark:border-zinc-600"
          >
            Запустить проверку снова
          </button>
        )}
      </div>
      {props.canManual && (
        <div className="space-y-2">
          <p className="text-sm text-zinc-600">Ручной вердикт</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={busy} className="rounded bg-green-700 px-2 py-1 text-sm text-white" onClick={() => manual("approved")}>
              Approve
            </button>
            <button type="button" disabled={busy} className="rounded bg-amber-600 px-2 py-1 text-sm text-white" onClick={() => manual("needs_revision")}>
              На доработку
            </button>
            <button type="button" disabled={busy} className="rounded bg-zinc-600 px-2 py-1 text-sm text-white" onClick={() => manual("manual_review")}>
              Ручная проверка
            </button>
            <button type="button" disabled={busy} className="rounded bg-red-700 px-2 py-1 text-sm text-white" onClick={() => manual("rejected")}>
              Отклонить
            </button>
          </div>
        </div>
      )}
      {props.canManual && (
        <div>
          <label className="block text-sm">
            Комментарий редактора
            <textarea
              className="mt-1 w-full rounded-md border border-zinc-300 px-2 py-1 dark:border-zinc-600 dark:bg-zinc-900"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={addComment}
            className="mt-2 rounded-md bg-zinc-900 px-3 py-1 text-sm text-white dark:bg-zinc-100 dark:text-black"
          >
            Добавить комментарий
          </button>
        </div>
      )}
    </div>
  );
}
