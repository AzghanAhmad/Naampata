import { ReportActionType } from "@prisma/client";

/** Fixed launch reason lists per moderation action (AP 4.4). One reason is required for every action. */
export const CLEAR_REASONS = ["Report was false", "Content is allowed", "Duplicate report"] as const;
export const REMOVE_REASONS = [
  "Fake or misleading",
  "Spam",
  "Scam",
  "Inappropriate",
  "Stolen photo or text (copyright)",
  "Banned or regulated content",
  "Dead or unsafe link",
  "Other rule broken",
] as const;
export const RESTORE_REASONS = ["Hidden by mistake", "Provider error", "Appeal won"] as const;
export const APPEAL_DECISION_REASONS = ["Original decision correct", "Original decision wrong", "New facts"] as const;

export type ModerationActionType = "CLEAR" | "REMOVE" | "RESTORE" | "RECORD_VIOLATION" | "ESCALATE";
export const MODERATION_ACTIONS: ModerationActionType[] = ["CLEAR", "REMOVE", "RESTORE", "RECORD_VIOLATION", "ESCALATE"];

/** Record violation uses the Remove list; Escalate has no list of its own in the spec, so it uses the Remove list too. */
export const REASONS_BY_ACTION: Record<ModerationActionType, readonly string[]> = {
  CLEAR: CLEAR_REASONS,
  REMOVE: REMOVE_REASONS,
  RESTORE: RESTORE_REASONS,
  RECORD_VIOLATION: REMOVE_REASONS,
  ESCALATE: REMOVE_REASONS,
};

export const ACTION_TO_PRISMA: Record<ModerationActionType, ReportActionType> = {
  CLEAR: ReportActionType.CLEAR,
  REMOVE: ReportActionType.REMOVE,
  RESTORE: ReportActionType.RESTORE,
  RECORD_VIOLATION: ReportActionType.RECORD_VIOLATION,
  ESCALATE: ReportActionType.ESCALATE,
};
