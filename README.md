# A1 Reviewer (standalone MVP)

Отдельное приложение по ТЗ: **веб (Next.js) + API + PostgreSQL + Prisma + OpenAI + Telegram-бот (Telegraf)**. Не подключается к A1, n8n и внешним контурам.

## Требования

- Node.js 20+
- PostgreSQL 16+ (или Docker)
- Ключ OpenAI для проверок

## Быстрый старт (локально)

1. Скопируйте окружение:

   ```bash
   cp .env.example .env
   ```

2. Укажите в `.env` как минимум:

   - `DATABASE_URL`
   - `JWT_SECRET` (длинная случайная строка)
   - `OPENAI_API_KEY` (для AI-проверок)
   - опционально `TELEGRAM_BOT_TOKEN`, `APP_PUBLIC_URL`

3. Примените миграции и seed:

   ```bash
   npx prisma migrate deploy
   npm run db:seed
   ```

4. Запуск веба:

   ```bash
   npm run dev
   ```

5. Вход в админку после seed:

   - Email: `admin@example.com`
   - Пароль: `admin12345` (или значения `ADMIN_EMAIL` / `ADMIN_PASSWORD` на момент запуска seed)

Пароль владельца в seed задаётся переменными окружения при выполнении `npm run db:seed`; значения по умолчанию указаны в `prisma/seed.ts`.

## Docker Compose

```bash
docker compose up --build
```

Сервисы: `postgres`, `app` (Next.js + `prisma migrate deploy`). Бот обрабатывается **внутри приложения** через вебхук, если у вас HTTPS (см. ниже).

## Telegram-бот

**Вебхук** — Telegram сам отправляет JSON-обновления на ваш URL (`POST /api/telegram/webhook`). **Polling** — отдельный процесс сам опрашивает сервер Telegram.

Как настроено сейчас:

1. Укажите **`TELEGRAM_BOT_TOKEN`** (от [@BotFather](https://t.me/BotFather)).
2. Укажите **`APP_PUBLIC_URL`**:
   - если это **`https://...`** (боевой домен, туннель вроде ngrok с HTTPS и т.п.) — при **`npm run start`** приложение само вызывает `setWebhook` на `{APP_PUBLIC_URL}/api/telegram/webhook`. Дополнительно в `.env` ничего для вебхука не нужно: секрет для заголовка `X-Telegram-Bot-Api-Secret-Token` считается из `JWT_SECRET` и токена (или задайте явно **`TELEGRAM_WEBHOOK_SECRET`**).
   - если это **`http://localhost:...`** — Telegram вебхук на localhost не повесить; для разработки запустите **`npm run bot`** (long polling). Перед этим вебхук на сервере лучше снять (скрипт делает `deleteWebhook` при старте polling).

3. Команды MVP: `/start`, `/submit`, `/my`, `/status <id>`, `/review <id>` (для editor/admin/owner).

Демо-инвайт после seed: `DEMO-INVITE-WRITER` (роль writer).

## Архитектура

- **API**: `src/app/api/**`, ответы с полями в `snake_case` (по мере возврата из Prisma-схемы).
- **Сервисы**: `src/services/*` (review, submission, audit, AI).
- **Адаптеры-заглушки**: `src/lib/adapters/*` (A1, ClickUp).
- **RBAC**: `src/lib/rbac.ts`, роли `owner | admin | editor | writer | viewer`.

## Smoke

```bash
npx tsx scripts/smoke.ts
```

## Ограничения MVP

Нет ClickUp/A1, SSO, RAG, мобильного клиента. Экспорт PDF и сложные очереди не реализованы. Вердикт AI дополнительно нормализуется на бэкенде (риски, confidence, пороги из `app_settings`).
