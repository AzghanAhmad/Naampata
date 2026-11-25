import { ConflictException } from "@nestjs/common";
import { ReportStatus } from "@prisma/client";

/** Every report status change must appear here; anything else is refused with 409. */
export const REPORT_TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  OPEN: ["UNDER_REVIEW"],
  UNDER_REVIEW: ["RESOLVED", "DISMISSED", "ESCALATED"],
  ESCALATED: ["UNDER_REVIEW"],
  RESOLVED: [],
  DISMISSED: [],
};

export function assertReportTransition(from: ReportStatus, to: ReportStatus) {
  if (!REPORT_TRANSITIONS[from].includes(to)) throw new ConflictException(`A report that is ${from.toLowerCase().replace("_", " ")} cannot become ${to.toLowerCase().replace("_", " ")}.`);
}

/** Statuses in which a report still counts as open for the duplicate guard. */
export const OPEN_REPORT_STATUSES: ReportStatus[] = ["OPEN", "UNDER_REVIEW", "ESCALATED"];
