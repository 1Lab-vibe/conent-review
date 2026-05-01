import { z } from "zod";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";

const Body = z.object({
  code: z.string().min(4),
  telegram_user_id: z.string().min(1),
  telegram_username: z.string().optional(),
  full_name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
});

export async function POST(req: Request) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }
  const inv = await prisma.inviteCode.findUnique({ where: { code: body.code } });
  if (!inv || !inv.is_active) return err("invalid_code", 400);
  if (inv.used_at) return err("code_used", 400);
  if (inv.expires_at && inv.expires_at < new Date()) return err("code_expired", 400);

  const existing = await prisma.user.findUnique({ where: { email: body.email } });
  if (existing) return err("email_taken", 400);

  const bcrypt = (await import("bcryptjs")).default;
  const hash = await bcrypt.hash(body.password, 10);

  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        email: body.email,
        password_hash: hash,
        full_name: body.full_name,
        role: inv.role,
        telegram_user_id: body.telegram_user_id,
        telegram_username: body.telegram_username,
      },
    });
    await tx.telegramAccount.create({
      data: {
        user_id: u.id,
        telegram_user_id: body.telegram_user_id,
        telegram_username: body.telegram_username,
        is_verified: true,
      },
    });
    await tx.inviteCode.update({
      where: { id: inv.id },
      data: { used_at: new Date(), used_by_user_id: u.id },
    });
    return u;
  });

  const { writeAudit } = await import("@/services/audit_service");
  await writeAudit({
    actor_user_id: user.id,
    actor_type: "telegram_user",
    action: "telegram_binding",
    target_type: "user",
    target_id: user.id,
    payload: { telegram_user_id: body.telegram_user_id },
  });

  return json({
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
    },
  });
}
