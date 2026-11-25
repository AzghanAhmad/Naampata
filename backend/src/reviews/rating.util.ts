import { Prisma, ReviewStatus } from "@prisma/client";

/** Recomputes Business.ratingAverage / ratingCount from PUBLISHED reviews. Call inside the same transaction as the change. */
export async function recalculateBusinessRating(tx: Prisma.TransactionClient, businessId: string): Promise<{ ratingAverage: number; ratingCount: number }> {
  const agg = await tx.review.aggregate({ where: { businessId, status: ReviewStatus.PUBLISHED }, _avg: { rating: true }, _count: { _all: true } });
  const ratingCount = agg._count._all;
  const ratingAverage = ratingCount ? Math.round((agg._avg.rating ?? 0) * 10) / 10 : 0;
  await tx.business.update({ where: { id: businessId }, data: { ratingAverage, ratingCount } });
  return { ratingAverage, ratingCount };
}
