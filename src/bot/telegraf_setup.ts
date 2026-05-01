import { Telegraf, Markup } from "telegraf";
import { SourceChannel } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { rateLimitTelegramSubmit } from "@/lib/rate-limit";
import { createSubmission, getDefaultProjectId } from "@/services/submission_service";
import { createAndRunReview, manualVerdict } from "@/services/review_service";
import { writeAudit } from "@/services/audit_service";
import bcrypt from "bcryptjs";

/** Сессии мастера привязки / отправки (общая память для вебхука и polling). */
export const telegramSessions = new Map<number, Record<string, unknown>>();

function appUrl() {
  return process.env.APP_PUBLIC_URL || "http://localhost:3000";
}

async function findUserByTelegram(telegramId: number) {
  return prisma.user.findFirst({
    where: { telegram_user_id: String(telegramId), is_active: true },
  });
}

export function registerTelegrafHandlers(bot: Telegraf) {
  bot.start(async (ctx) => {
    const id = ctx.from?.id;
    if (!id) return;
    const u = await findUserByTelegram(id);
    if (u) {
      await ctx.reply(
        `Привет, ${u.full_name}. Аккаунт привязан. Команды: /help /submit /my`,
      );
      return;
    }
    telegramSessions.set(id, { mode: "bind", step: "invite" });
    await ctx.reply("Введите инвайт-код (например из seed: DEMO-INVITE-WRITER).");
  });

  bot.help(async (ctx) => {
    const id = ctx.from?.id;
    if (!id) return;
    const u = await findUserByTelegram(id);
    if (!u) {
      await ctx.reply("/start — привязка по инвайту.");
      return;
    }
    await ctx.reply(
      u.role === "editor" || u.role === "admin" || u.role === "owner"
        ? "Команды: /submit /my /status <id> /review <id> /admin"
        : "Команды: /submit /my /status <id>",
    );
  });

  bot.command("admin", async (ctx) => {
    const id = ctx.from?.id;
    if (!id) return;
    const u = await findUserByTelegram(id);
    if (!u || (u.role !== "admin" && u.role !== "owner")) {
      await ctx.reply("Недостаточно прав.");
      return;
    }
    await ctx.reply("Админ: управление через веб /users /settings /audit.");
  });

  bot.command("my", async (ctx) => {
    const id = ctx.from?.id;
    if (!id) return;
    const u = await findUserByTelegram(id);
    if (!u) {
      await ctx.reply("Сначала /start и инвайт.");
      return;
    }
    const subs = await prisma.scriptSubmission.findMany({
      where: { author_user_id: u.id, archived_at: null },
      orderBy: { updated_at: "desc" },
      take: 5,
      include: { latest_review_run: true },
    });
    if (!subs.length) {
      await ctx.reply("Пока нет сценариев.");
      return;
    }
    const lines = subs.map(
      (s) =>
        `• ${s.id.slice(0, 8)}… ${s.title} — ${s.status} (${s.latest_review_run?.overall_score ?? "—"})`,
    );
    await ctx.reply(lines.join("\n"));
  });

  bot.command("status", async (ctx) => {
    const id = ctx.from?.id;
    if (!id) return;
    const u = await findUserByTelegram(id);
    if (!u) return ctx.reply("Нет привязки.");
    const arg = ctx.message.text.split(" ").slice(1)[0];
    if (!arg) return ctx.reply("Использование: /status <submission_id>");
    const sub = await prisma.scriptSubmission.findFirst({
      where: { id: arg, author_user_id: u.id },
      include: { latest_review_run: true },
    });
    if (!sub) return ctx.reply("Не найдено.");
    await ctx.reply(
      `Статус: ${sub.status}\nScore: ${sub.latest_review_run?.overall_score ?? "—"}\nВердикт: ${sub.latest_review_run?.verdict ?? "—"}`,
    );
  });

  bot.command("submit", async (ctx) => {
    const id = ctx.from?.id;
    if (!id) return;
    const u = await findUserByTelegram(id);
    if (!u) {
      telegramSessions.set(id, { mode: "bind", step: "invite" });
      return ctx.reply("Сначала привязка: /start");
    }
    if (!rateLimitTelegramSubmit(String(id))) return ctx.reply("Слишком часто, попробуйте позже.");
    telegramSessions.set(id, { mode: "submit", title: "", brief: "", script: "" });
    await ctx.reply("Название сценария?");
  });

  bot.command("review", async (ctx) => {
    const id = ctx.from?.id;
    if (!id) return;
    const u = await findUserByTelegram(id);
    if (!u || (u.role !== "editor" && u.role !== "admin" && u.role !== "owner")) {
      return ctx.reply("Команда только для editor/admin/owner.");
    }
    const arg = ctx.message.text.split(" ").slice(1)[0];
    if (!arg) return ctx.reply("/review <id>");
    const sub = await prisma.scriptSubmission.findUnique({ where: { id: arg } });
    if (!sub) return ctx.reply("Не найдено.");
    await ctx.reply(
      `${sub.title} — ${sub.status}`,
      Markup.inlineKeyboard([
        [Markup.button.callback("approve", `v:${arg}:approved`)],
        [Markup.button.callback("needs_revision", `v:${arg}:needs_revision`)],
        [Markup.button.callback("manual_review", `v:${arg}:manual_review`)],
        [Markup.button.callback("rejected", `v:${arg}:rejected`)],
      ]),
    );
  });

  bot.action(/^v:(.+):(approved|needs_revision|manual_review|rejected)$/, async (ctx) => {
    const m = ctx.match;
    const submissionId = m[1];
    const verdict = m[2] as "approved" | "needs_revision" | "manual_review" | "rejected";
    const tid = ctx.from?.id;
    if (!tid) return;
    const u = await findUserByTelegram(tid);
    if (!u || (u.role !== "editor" && u.role !== "admin" && u.role !== "owner")) {
      return ctx.answerCbQuery("Нет прав");
    }
    await manualVerdict({ submission_id: submissionId, verdict, actor: u, note: "telegram" });
    await ctx.answerCbQuery("OK");
    await ctx.editMessageText(`Вердикт обновлён: ${verdict}`);
  });

  bot.on("text", async (ctx) => {
    const id = ctx.from?.id;
    const text = ctx.message.text;
    if (!id || text.startsWith("/")) return;
    const s = telegramSessions.get(id);
    if (!s?.mode) return;

    if (s.mode === "bind") {
      if (s.step === "invite") {
        const inv = await prisma.inviteCode.findUnique({ where: { code: text.trim() } });
        if (!inv || !inv.is_active || inv.used_at) {
          return ctx.reply("Неверный или использованный код.");
        }
        telegramSessions.set(id, {
          mode: "bind",
          step: "email",
          invite: inv.id,
          code: text.trim(),
        });
        return ctx.reply("Email для аккаунта:");
      }
      if (s.step === "email") {
        telegramSessions.set(id, { ...s, step: "password", email: text.trim() });
        return ctx.reply("Пароль (мин. 6 символов):");
      }
      if (s.step === "password") {
        if (text.trim().length < 6) return ctx.reply("Пароль слишком короткий.");
        telegramSessions.set(id, { ...s, step: "name", password: text.trim() });
        return ctx.reply("ФИО:");
      }
      if (s.step === "name") {
        const inv = await prisma.inviteCode.findUnique({ where: { id: String(s.invite) } });
        if (!inv || inv.used_at) return ctx.reply("Инвайт недоступен.");
        const email = String(s.email);
        const exists = await prisma.user.findUnique({ where: { email } });
        if (exists) return ctx.reply("Email уже занят — войдите в веб.");
        const hash = await bcrypt.hash(String(s.password), 10);
        const user = await prisma.$transaction(async (tx) => {
          const u = await tx.user.create({
            data: {
              email,
              password_hash: hash,
              full_name: text.trim(),
              role: inv.role,
              telegram_user_id: String(id),
              telegram_username: ctx.from?.username,
            },
          });
          await tx.telegramAccount.create({
            data: {
              user_id: u.id,
              telegram_user_id: String(id),
              telegram_username: ctx.from?.username,
              is_verified: true,
            },
          });
          await tx.inviteCode.update({
            where: { id: inv.id },
            data: { used_at: new Date(), used_by_user_id: u.id },
          });
          return u;
        });
        await writeAudit({
          actor_user_id: user.id,
          actor_type: "telegram_user",
          action: "telegram_binding",
          target_type: "user",
          target_id: user.id,
        });
        telegramSessions.delete(id);
        return ctx.reply(`Готово. Аккаунт ${user.email} привязан. /submit`);
      }
    }

    if (s.mode === "submit") {
      if (!s.title) {
        telegramSessions.set(id, { ...s, title: text.trim() });
        return ctx.reply("Краткий бриф?");
      }
      if (!s.brief) {
        telegramSessions.set(id, { ...s, brief: text.trim() });
        return ctx.reply("Пришлите текст сценария одним сообщением.");
      }
      if (!s.script) {
        telegramSessions.set(id, { ...s, script: text });
        const preview = `Название: ${s.title}\nБриф: ${s.brief}\nТекст: ${text.slice(0, 400)}…\n\nЗапустить AI-проверку?`;
        return ctx.reply(
          preview,
          Markup.inlineKeyboard([[Markup.button.callback("Да, проверить", "run_ai")]]),
        );
      }
    }
  });

  bot.action("run_ai", async (ctx) => {
    const tid = ctx.from?.id;
    if (!tid) return;
    const s = telegramSessions.get(tid);
    if (s?.mode !== "submit" || !s.title || !s.brief || !s.script) {
      return ctx.answerCbQuery("Сессия устарела — /submit");
    }
    const u = await findUserByTelegram(tid);
    if (!u) return ctx.answerCbQuery("Нет пользователя");
    await ctx.answerCbQuery("Запуск…");
    const project_id = await getDefaultProjectId();
    const { submission, version } = await createSubmission({
      author: u,
      title: String(s.title),
      brief: String(s.brief),
      script_text: String(s.script),
      source_channel: SourceChannel.telegram,
      project_id,
    });
    await writeAudit({
      actor_user_id: u.id,
      actor_type: "telegram_user",
      action: "submission_created",
      target_type: "script_submission",
      target_id: submission.id,
    });
    const run = await createAndRunReview({
      submission_id: submission.id,
      script_version_id: version.id,
      actor: u,
      actor_type: "telegram_user",
    });
    telegramSessions.delete(tid);
    const url = `${appUrl()}/submissions/${submission.id}`;
    await ctx.editMessageText(
      `Готово.\nScore: ${run.overall_score ?? "—"}\nВердикт: ${run.verdict ?? "—"}\n${url}`,
      Markup.inlineKeyboard([[Markup.button.url("Открыть в веб", url)]]),
    );
  });
}
