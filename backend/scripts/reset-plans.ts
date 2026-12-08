/**
 * One-off maintenance script: sets the given businesses back to the FREE plan, with an audit row for each.
 * Use it for businesses that show Paid without a store purchase (for example Syam Cafe and DevXion).
 *
 *   npm run plans:reset -- "Syam Cafe" "DevXion"            DRY RUN: prints what would change, changes nothing
 *   npm run plans:reset -- "Syam Cafe" "DevXion" --yes      applies it, in one transaction (all or nothing)
 *
 * Arguments are business names (case-insensitive, exact) or business ids. Uses DATABASE_URL from the environment (or backend/.env).
 * Only businesses that are on PAID without a verified store purchase are touched; a Paid plan backed by a STORE purchase is left alone.
 * It is a person at a shell, not an admin-panel action: no admin screen can change a plan.
 */
import { PrismaClient } from "@prisma/client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function main() {
  const args = process.argv.slice(2);
  const execute = args.includes("--yes");
  const wanted = args.filter((a) => !a.startsWith("--")).map((a) => a.trim()).filter(Boolean);
  if (!wanted.length) {
    console.error('Usage: npm run plans:reset -- "Business name" <business id> ... [--yes]');
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const ids = wanted.filter((w) => UUID.test(w));
    const names = wanted.filter((w) => !UUID.test(w));
    const found = await prisma.business.findMany({
      where: { OR: [...(ids.length ? [{ id: { in: ids } }] : []), ...names.map((n) => ({ name: { equals: n, mode: "insensitive" as const } }))] },
      select: { id: true, name: true, plan: true, planSource: true, planSourceRef: true, owner: { select: { email: true } } },
    });
    for (const w of wanted) {
      const hit = found.some((b) => b.id === w || b.name.toLowerCase() === w.toLowerCase());
      if (!hit) console.log(`not found (skipped): ${w}`);
    }
    const todo = found.filter((b) => b.plan === "PAID" && b.planSource !== "STORE");
    for (const b of found) {
      if (!todo.includes(b)) console.log(`leaving alone: ${b.name} (${b.id}) plan=${b.plan} source=${b.planSource ?? "-"}`);
    }
    if (!todo.length) {
      console.log("Nothing to change.");
      return;
    }
    console.log(execute ? "RESETTING to FREE:" : "DRY RUN. Would reset to FREE (add --yes to apply):");
    for (const b of todo) console.log(`  ${b.name}  id=${b.id}  owner=${b.owner.email}  plan=${b.plan}  source=${b.planSource ?? "unknown"}`);
    if (!execute) return;

    await prisma.$transaction(async (tx) => {
      for (const b of todo) {
        await tx.business.update({ where: { id: b.id }, data: { plan: "FREE", planSource: null, planSourceRef: null } });
        await tx.auditLog.create({
          data: {
            actorType: "SYSTEM",
            action: "BUSINESS_PLAN_RESET",
            resourceType: "Business",
            resourceId: b.id,
            oldValue: { plan: b.plan, planSource: b.planSource },
            newValue: { plan: "FREE" },
            reason: "Paid plan had no verified store purchase (reset by maintenance script reset-plans.ts)",
            metadata: { script: "reset-plans.ts" },
          },
        });
      }
    });
    console.log(`Done: ${todo.length} business(es) set to FREE, audit rows written.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
