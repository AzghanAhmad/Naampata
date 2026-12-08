/**
 * Safe maintenance script: deletes user accounts by email, with the rows that belong to them.
 *
 *   npm run users:delete -- a@x.com b@y.com            DRY RUN: prints what would be deleted, changes nothing
 *   npm run users:delete -- a@x.com b@y.com --yes      deletes, in one transaction (all or nothing)
 *
 * Uses DATABASE_URL from the environment (or backend/.env). On Railway run it from the backend service shell.
 * There is no account-deletion service in the API that removes a user immediately (account deletion there is a 30-day
 * pending state), so this deletes in the right order itself. Audit rows are left intact (they only hold the user id).
 */
import { PrismaClient } from "@prisma/client";

async function main() {
  const args = process.argv.slice(2);
  const execute = args.includes("--yes");
  const emails = args.filter((a) => !a.startsWith("--")).map((a) => a.trim().toLowerCase()).filter(Boolean);
  if (!emails.length) {
    console.error("Usage: npm run users:delete -- email1 email2 ... [--yes]");
    process.exit(1);
  }

  const prisma = new PrismaClient();
  try {
    const users = await prisma.user.findMany({ where: { email: { in: emails } }, select: { id: true, email: true, status: true, createdAt: true } });
    const found = new Set(users.map((u) => u.email));
    for (const e of emails) if (!found.has(e)) console.log(`not found (skipped): ${e}`);
    if (!users.length) return;
    const ids = users.map((u) => u.id);
    const businesses = await prisma.business.findMany({ where: { ownerId: { in: ids } }, select: { id: true } });
    const businessIds = businesses.map((b) => b.id);

    console.log(execute ? "DELETING these accounts:" : "DRY RUN. Would delete these accounts (add --yes to execute):");
    for (const u of users) console.log(`  ${u.email}  id=${u.id}  status=${u.status}  created=${u.createdAt.toISOString()}`);

    // Order matters: children first, the Restrict relations (Business owner, Review author) before the user rows.
    const steps: { label: string; count: () => Promise<number>; run: () => Promise<unknown> }[] = [
      { label: "chat messages sent", count: () => prisma.chatMessage.count({ where: { senderId: { in: ids } } }), run: () => prisma.chatMessage.deleteMany({ where: { senderId: { in: ids } } }) },
      { label: "chat threads", count: () => prisma.chatThread.count({ where: { userId: { in: ids } } }), run: () => prisma.chatThread.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "requests", count: () => prisma.consumerRequest.count({ where: { userId: { in: ids } } }), run: () => prisma.consumerRequest.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "review replies", count: () => prisma.reviewReply.count({ where: { authorId: { in: ids } } }), run: () => prisma.reviewReply.deleteMany({ where: { authorId: { in: ids } } }) },
      { label: "reviews written", count: () => prisma.review.count({ where: { authorId: { in: ids } } }), run: () => prisma.review.deleteMany({ where: { authorId: { in: ids } } }) },
      { label: "saved items", count: () => prisma.savedItem.count({ where: { userId: { in: ids } } }), run: () => prisma.savedItem.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "business follows", count: () => prisma.businessFollow.count({ where: { userId: { in: ids } } }), run: () => prisma.businessFollow.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "business views", count: () => prisma.businessView.count({ where: { userId: { in: ids } } }), run: () => prisma.businessView.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "listing views", count: () => prisma.listingView.count({ where: { userId: { in: ids } } }), run: () => prisma.listingView.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "marketing email log", count: () => prisma.marketingEmailLog.count({ where: { userId: { in: ids } } }), run: () => prisma.marketingEmailLog.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "rate limit overrides", count: () => prisma.rateLimitOverride.count({ where: { userId: { in: ids } } }), run: () => prisma.rateLimitOverride.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "businesses owned", count: async () => businessIds.length, run: () => prisma.business.deleteMany({ where: { ownerId: { in: ids } } }) },
      { label: "sessions", count: () => prisma.session.count({ where: { userId: { in: ids } } }), run: () => prisma.session.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "verification tokens", count: () => prisma.verificationToken.count({ where: { userId: { in: ids } } }), run: () => prisma.verificationToken.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "email codes", count: () => prisma.emailCode.count({ where: { userId: { in: ids } } }), run: () => prisma.emailCode.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "notifications", count: () => prisma.notification.count({ where: { userId: { in: ids } } }), run: () => prisma.notification.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "notification preferences", count: () => prisma.notificationPreference.count({ where: { userId: { in: ids } } }), run: () => prisma.notificationPreference.deleteMany({ where: { userId: { in: ids } } }) },
      { label: "users (profile, roles, memberships, appeals cascade)", count: async () => ids.length, run: () => prisma.user.deleteMany({ where: { id: { in: ids } } }) },
    ];

    for (const s of steps) console.log(`  ${s.label}: ${await s.count()}`);
    console.log("  audit log rows: kept");

    if (!execute) {
      console.log("\nNothing was changed. Run again with --yes to delete.");
      return;
    }
    // The same operations as listed above, atomically: any failure rolls everything back.
    await prisma.$transaction(async (tx) => {
      const ids2 = ids;
      await tx.chatMessage.deleteMany({ where: { senderId: { in: ids2 } } });
      await tx.chatThread.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.consumerRequest.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.reviewReply.deleteMany({ where: { authorId: { in: ids2 } } });
      await tx.review.deleteMany({ where: { authorId: { in: ids2 } } });
      await tx.savedItem.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.businessFollow.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.businessView.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.listingView.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.marketingEmailLog.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.rateLimitOverride.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.business.deleteMany({ where: { ownerId: { in: ids2 } } });
      await tx.session.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.verificationToken.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.emailCode.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.notification.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.notificationPreference.deleteMany({ where: { userId: { in: ids2 } } });
      await tx.user.deleteMany({ where: { id: { in: ids2 } } });
    }, { timeout: 120_000 });
    console.log("\nDone. The accounts and their rows are deleted.");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("Failed, nothing was deleted:", e instanceof Error ? e.message : e);
  process.exit(1);
});
