import type { ActorType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export async function writeAudit(input: {
  actor_user_id?: string | null;
  actor_type: ActorType;
  action: string;
  target_type: string;
  target_id?: string | null;
  payload?: Prisma.InputJsonValue;
}) {
  await prisma.auditLog.create({
    data: {
      actor_user_id: input.actor_user_id ?? undefined,
      actor_type: input.actor_type,
      action: input.action,
      target_type: input.target_type,
      target_id: input.target_id ?? undefined,
      payload: input.payload ?? undefined,
    },
  });
}
