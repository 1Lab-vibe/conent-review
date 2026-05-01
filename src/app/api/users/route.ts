import { z } from "zod";
import bcrypt from "bcryptjs";
import { getCurrentUser } from "@/lib/auth";
import { canManageUsers } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/services/audit_service";
import type { UserRole } from "@prisma/client";

export async function GET() {
  const me = await getCurrentUser();
  if (!me || !canManageUsers(me)) return err("forbidden", 403);
  const users = await prisma.user.findMany({
    orderBy: { created_at: "desc" },
    select: {
      id: true,
      email: true,
      full_name: true,
      role: true,
      is_active: true,
      telegram_user_id: true,
      created_at: true,
      last_login_at: true,
    },
  });
  return json({ users });
}

const CreateBody = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  full_name: z.string().min(1),
  role: z.enum(["owner", "admin", "editor", "writer", "viewer"]),
});

export async function POST(req: Request) {
  const me = await getCurrentUser();
  if (!me || !canManageUsers(me)) return err("forbidden", 403);
  let body: z.infer<typeof CreateBody>;
  try {
    body = CreateBody.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }
  if (me.role === "admin" && (body.role === "owner" || body.role === "admin")) {
    return err("forbidden_role", 403);
  }
  const hash = await bcrypt.hash(body.password, 10);
  const user = await prisma.user.create({
    data: {
      email: body.email,
      password_hash: hash,
      full_name: body.full_name,
      role: body.role as UserRole,
    },
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "user_created",
    target_type: "user",
    target_id: user.id,
    payload: { email: user.email, role: user.role },
  });
  return json({
    user: {
      id: user.id,
      email: user.email,
      full_name: user.full_name,
      role: user.role,
    },
  });
}
