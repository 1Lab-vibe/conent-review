/**
 * Лёгкий smoke: БД доступна, seed-пользователь есть, RBAC-константы на месте.
 * Запуск: npx tsx scripts/smoke.ts (из корня, с DATABASE_URL в .env)
 */
import "dotenv/config";
import { prisma } from "../src/lib/prisma";
import { canTriggerReview } from "../src/lib/rbac";

async function main() {
  const owner = await prisma.user.findFirst({ where: { role: "owner" } });
  if (!owner) throw new Error("No owner user — run npm run db:seed");
  if (!canTriggerReview(owner, owner.id)) throw new Error("canTriggerReview self failed");
  const n = await prisma.reviewCriterion.count();
  if (n < 5) throw new Error("Expected seeded criteria");
  console.log("smoke OK", { owner: owner.email, criteria: n });
}

main()
  .then(() => prisma.$disconnect())
  .catch((e) => {
    console.error(e);
    prisma.$disconnect();
    process.exit(1);
  });
