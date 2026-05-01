import { z } from "zod";
import { randomBytes } from "crypto";
import { getCurrentUser } from "@/lib/auth";
import { canManageUsers } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/services/audit_service";
import type { UserRole } from "@prisma/client";

export async function GET() {
  const me = await getCurrentUser();
  if (!me || !canManageUsers(me)) return err("forbidden", 403);
  const codes = await prisma.inviteCode.findMany({
    orderBy: { created_at: "desc" },
    take: 100,
  });
  return json({ invite_codes: codes });
}

const CreateBody = z.object({
  role: z.enum(["owner", "admin", "editor", "writer", "viewer"]),
  expires_at: z.string().datetime().optional(),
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
  const code = `INV-${randomBytes(8).toString("hex").toUpperCase()}`;
  const row = await prisma.inviteCode.create({
    data: {
      code,
      role: body.role as UserRole,
      created_by_user_id: me.id,
      expires_at: body.expires_at ? new Date(body.expires_at) : null,
    },
  });
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "invite_code_created",
    target_type: "invite_code",
    target_id: row.id,
  });
  return json({ invite_code: row });
}
