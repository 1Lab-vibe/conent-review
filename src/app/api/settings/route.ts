import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { canViewSettings } from "@/lib/rbac";
import { err, json } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/services/audit_service";

export async function GET() {
  const me = await getCurrentUser();
  if (!me || !canViewSettings(me)) return err("forbidden", 403);
  const rows = await prisma.appSetting.findMany({ orderBy: { key: "asc" } });
  return json({
    settings: rows,
    env_hint: {
      app_public_url: process.env.APP_PUBLIC_URL ?? "",
      telegram_mode: process.env.TELEGRAM_MODE ?? "polling",
    },
  });
}

const PatchBody = z.object({
  entries: z.array(z.object({ key: z.string(), value: z.string() })),
});

export async function PATCH(req: Request) {
  const me = await getCurrentUser();
  if (!me || !canViewSettings(me)) return err("forbidden", 403);
  let body: z.infer<typeof PatchBody>;
  try {
    body = PatchBody.parse(await req.json());
  } catch {
    return err("invalid_body", 400);
  }
  for (const e of body.entries) {
    await prisma.appSetting.upsert({
      where: { key: e.key },
      create: { key: e.key, value: e.value },
      update: { value: e.value },
    });
  }
  await writeAudit({
    actor_user_id: me.id,
    actor_type: "user",
    action: "settings_updated",
    target_type: "app_settings",
    target_id: "bulk",
    payload: { keys: body.entries.map((x) => x.key) },
  });
  const rows = await prisma.appSetting.findMany();
  return json({ settings: rows });
}
