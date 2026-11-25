import { ConflictException } from "@nestjs/common";
import { AppealStatus } from "@prisma/client";

/** Every appeal status change must appear here. UPHELD and OVERTURNED are final (Rulebook 3.10.4). */
export const APPEAL_TRANSITIONS: Record<AppealStatus, AppealStatus[]> = {
  SUBMITTED: ["UNDER_REVIEW"],
  UNDER_REVIEW: ["UPHELD", "OVERTURNED"],
  UPHELD: [],
  OVERTURNED: [],
};

export function assertAppealTransition(from: AppealStatus, to: AppealStatus) {
  if (!APPEAL_TRANSITIONS[from].includes(to)) {
    throw new ConflictException(from === "UPHELD" || from === "OVERTURNED" ? "This appeal is already decided. The decision is final." : `An appeal that is ${from.toLowerCase().replace("_", " ")} cannot become ${to.toLowerCase().replace("_", " ")}.`);
  }
}
