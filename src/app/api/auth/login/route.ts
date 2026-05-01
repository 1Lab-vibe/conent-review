import { z } from "zod";
import bcrypt from "bcryptjs";
import { UserRole, type User } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { signSession, setSessionCookie } from "@/lib/auth";
import { err, json } from "@/lib/http";
import { rateLimitLogin } from "@/lib/rate-limit";
import { writeAudit } from "@/services/audit_service";

const Body = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

/** Локальный вход по ADMIN_* из .env: не в production, либо явно ALLOW_ENV_ADMIN_LOGIN=1. */
function envAdminBootstrapAllowed(): boolean {
  if (process.env.ALLOW_ENV_ADMIN_LOGIN === "0") return false;
  if (process.env.ALLOW_ENV_ADMIN_LOGIN === "1") return true;
  return process.env.NODE_ENV !== "production";
}

/**
 * Если разрешён локальный bootstrap: введённые email/пароль совпадают с ADMIN_EMAIL / ADMIN_PASSWORD из .env,
 * создаём или обновляем владельца в БД (email в нижнем регистре).
 * В production по умолчанию выключено (NODE_ENV=production), если только не ALLOW_ENV_ADMIN_LOGIN=1.
 */
async function tryDevAdminFromEnv(body: { email: string; password: string }): Promise<User | null> {
  if (!envAdminBootstrapAllowed()) return null;
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = (process.env.ADMIN_PASSWORD ?? "").trim();
  if (!adminEmail || adminPassword.length < 1) return null;
  const pwdIn = body.password.trim();
  if (body.email !== adminEmail || pwdIn !== adminPassword) return null;
  const hash = await bcrypt.hash(adminPassword, 10);
  return prisma.user.upsert({
    where: { email: adminEmail },
    create: {
      email: adminEmail,
      password_hash: hash,
      full_name: "Администратор",
      role: UserRole.owner,
      is_active: true,
    },
    update: {
      password_hash: hash,
      role: UserRole.owner,
      is_active: true,
    },
  });
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (!rateLimitLogin(ip)) return err("rate_limited", 429);
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }

  try {
    let user = await prisma.user.findFirst({
      where: { email: { equals: body.email, mode: "insensitive" } },
    });
    let authed = false;
    if (user?.is_active) {
      authed = await bcrypt.compare(body.password, user.password_hash);
    }
    if (!authed) {
      const boot = await tryDevAdminFromEnv(body);
      if (boot?.is_active) {
        user = boot;
        authed = true;
      }
    }
    if (!user || !user.is_active || !authed) return err("invalid_credentials", 401);

    await prisma.user.update({
      where: { id: user.id },
      data: { last_login_at: new Date() },
    });
    const token = await signSession({
      sub: user.id,
      role: user.role,
      email: user.email,
    });
    await setSessionCookie(token);
    await writeAudit({
      actor_user_id: user.id,
      actor_type: "user",
      action: "login",
      target_type: "user",
      target_id: user.id,
    });
    return json({
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[auth/login]", msg);
    return json(
      {
        error: "database_unavailable",
        message: "Не удалось подключиться к базе или выполнить запрос. Проверьте DATABASE_URL и что PostgreSQL запущен.",
      },
      503,
    );
  }
}
