import { getTelegramWebhookSecret } from "@/lib/telegram_webhook_secret";

/**
 * Если задан TELEGRAM_BOT_TOKEN и APP_PUBLIC_URL начинается с https://,
 * регистрирует вебхук на {APP_PUBLIC_URL}/api/telegram/webhook (отдельный процесс бота не нужен).
 */
export async function ensureTelegramWebhook(): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return;

  const base = (process.env.APP_PUBLIC_URL ?? "").replace(/\/$/, "");
  if (!base.startsWith("https://")) {
    console.info(
      "[telegram] APP_PUBLIC_URL не HTTPS — вебхук не настраивается. Для локальной разработки запустите: npm run bot",
    );
    return;
  }

  const secret = getTelegramWebhookSecret();
  const url = `${base}/api/telegram/webhook`;
  const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      url,
      secret_token: secret,
    }),
  });
  const data = (await res.json()) as { ok?: boolean; description?: string };
  if (!data.ok) {
    console.error("[telegram] setWebhook failed:", data.description ?? data);
    return;
  }
  console.info("[telegram] webhook:", url);
}
