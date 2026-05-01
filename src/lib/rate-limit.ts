type Bucket = { count: number; reset_at: number };

const buckets = new Map<string, Bucket>();

const WINDOW_MS = 60_000;
const MAX_LOGIN = 20;
const MAX_TG = 30;

function take(key: string, max: number): boolean {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now > b.reset_at) {
    buckets.set(key, { count: 1, reset_at: now + WINDOW_MS });
    return true;
  }
  if (b.count >= max) return false;
  b.count += 1;
  return true;
}

export function rateLimitLogin(key: string): boolean {
  return take(`login:${key}`, MAX_LOGIN);
}

export function rateLimitTelegramSubmit(telegramUserId: string): boolean {
  return take(`tg_submit:${telegramUserId}`, MAX_TG);
}
