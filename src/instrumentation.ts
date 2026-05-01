export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  try {
    const { ensureTelegramWebhook } = await import("@/lib/telegram_webhook_setup");
    await ensureTelegramWebhook();
  } catch (e) {
    console.error("[instrumentation] telegram webhook:", e);
  }
}
