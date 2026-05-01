import { createHash } from "crypto";

/**
 * Секрет для заголовка X-Telegram-Bot-Api-Secret-Token (setWebhook).
 * Можно задать явно TELEGRAM_WEBHOOK_SECRET (8–256 символов); иначе стабильно считается из JWT + токена бота.
 */
export function getTelegramWebhookSecret(): string {
  const explicit = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (explicit && explicit.length >= 8) return explicit.slice(0, 256);
  const jwt = process.env.JWT_SECRET ?? "";
  const tok = process.env.TELEGRAM_BOT_TOKEN ?? "";
  return createHash("sha256")
    .update(`tg-webhook|${jwt}|${tok}`)
    .digest("hex")
    .slice(0, 64);
}
