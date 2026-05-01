import { clearSessionCookie, getSession } from "@/lib/auth";
import { json } from "@/lib/http";
import { writeAudit } from "@/services/audit_service";

export async function POST() {
  const s = await getSession();
  await clearSessionCookie();
  if (s?.sub) {
    await writeAudit({
      actor_user_id: s.sub,
      actor_type: "user",
      action: "logout",
      target_type: "user",
      target_id: s.sub,
    });
  }
  return json({ ok: true });
}
