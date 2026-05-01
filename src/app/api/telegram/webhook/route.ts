import type { Update } from "telegraf/types";
import { getTelegrafForWebhook } from "@/lib/telegram_bot";
import { getTelegramWebhookSecret } from "@/lib/telegram_webhook_secret";

export async function POST(req: Request) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    return Response.json({ ok: false, error: "telegram_not_configured" }, { status: 503 });
  }

  const expected = getTelegramWebhookSecret();
  const header = req.headers.get("x-telegram-bot-api-secret-token");
  if (!header || header !== expected) {
    return new Response("forbidden", { status: 403 });
  }

  let update: Update;
  try {
    update = (await req.json()) as Update;
  } catch {
    return new Response("bad request", { status: 400 });
  }

  const bot = getTelegrafForWebhook();
  await bot.handleUpdate(update);
  return Response.json({ ok: true });
}
