import { ConflictException } from "@nestjs/common";
import { ReviewStatus } from "@prisma/client";

/** Every review status change must appear here; anything else is refused with 409. */
export const REVIEW_TRANSITIONS: Record<ReviewStatus, ReviewStatus[]> = {
  CHECKING: ["PUBLISHED", "REMOVED", "DELETED"],
  PUBLISHED: ["CHECKING", "REMOVED", "DELETED"],
  REMOVED: ["PUBLISHED"],
  DELETED: [],
};

export function assertReviewTransition(from: ReviewStatus, to: ReviewStatus) {
  if (!REVIEW_TRANSITIONS[from].includes(to)) throw new ConflictException(`A review that is ${from.toLowerCase()} cannot become ${to.toLowerCase()}.`);
}
