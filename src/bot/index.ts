import "dotenv/config";
import { createTelegrafForPolling } from "@/lib/telegram_bot";

const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
if (!token) {
  console.error("TELEGRAM_BOT_TOKEN is not set");
  process.exit(1);
}

const bot = createTelegrafForPolling();

/** Снимаем вебхук, чтобы не получать дубликаты, если раньше был HTTPS-деплой. */
bot.telegram
  .deleteWebhook({ drop_pending_updates: false })
  .then(() => bot.launch())
  .then(() => console.log("Telegram bot: long polling (локальный режим)"))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });

process.once("SIGINT", () => bot.stop("SIGINT"));
process.once("SIGTERM", () => bot.stop("SIGTERM"));
