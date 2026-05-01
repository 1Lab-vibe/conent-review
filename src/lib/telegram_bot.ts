import { Telegraf } from "telegraf";
import { registerTelegrafHandlers } from "@/bot/telegraf_setup";

let singleton: Telegraf | null = null;

/** Один экземпляр для обработки вебхуков внутри Next.js. */
export function getTelegrafForWebhook(): Telegraf {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  if (!singleton) {
    singleton = new Telegraf(token);
    registerTelegrafHandlers(singleton);
  }
  return singleton;
}

/** Отдельный процесс polling — свой экземпляр, чтобы не смешивать с singleton. */
export function createTelegrafForPolling(): Telegraf {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) throw new Error("TELEGRAM_BOT_TOKEN is not set");
  const bot = new Telegraf(token);
  registerTelegrafHandlers(bot);
  return bot;
}
