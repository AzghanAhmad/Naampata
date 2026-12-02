import type { BadgeTone } from "@/components/ui";
import type { ItemBase, ItemState } from "@/types/item";

/** Rule 6.5.1: only a Draft, or a Pending item sent back to fix, is editable. */
export const canEdit = (i: Pick<ItemBase, "state" | "checkFailure">) => i.state === "DRAFT" || (i.state === "PENDING" && !!i.checkFailure);

/** Rule 6.6.5 / 3.12.5: End, Delete, Duplicate and Cancel lock while Under Review or emergency-hidden. */
export const isFlagLocked = (i: Pick<ItemBase, "flags">) => !!i.flags?.some((f) => f === "UNDER_REVIEW" || f === "EMERGENCY_HIDDEN");

export const hasStarted = (i: Pick<ItemBase, "startsAt">, now = Date.now()) => !i.startsAt || new Date(i.startsAt).getTime() <= now;

/** The actions each state allows (Rules 6.2.2, 6.5.1, 6.6.5, AU 3.2). */
export function allowedActions(i: ItemBase, now = Date.now()) {
  const locked = isFlagLocked(i);
  const live = i.state === "LIVE" || i.state === "SCHEDULED";
  const started = hasStarted(i, now);
  return {
    edit: canEdit(i),
    /** Shown greyed on a Scheduled or Live item, with the AU 5.5 hint. */
    editGreyed: live,
    submit: i.state === "DRAFT",
    buyDays: live,
    cancel: i.kind !== "OPPORTUNITY" && live && !started && !locked,
    end: i.state === "LIVE" && started && !locked,
    remove: i.state !== "REMOVED" && i.state !== "DELETED" && !locked,
    duplicate: i.state !== "DELETED" && !locked,
    copyToPlace: i.state !== "DELETED" && !locked,
    appeal: !i.appealSubmittedAt && ((i.state === "PENDING" && !!i.checkFailure) || i.state === "REMOVED"),
    fixAndRepublish: !!i.flags?.includes("RULE_HIDDEN"),
    locked,
  };
}

/**
 * AU 4.4 dashboard labels. "Past" is the only word for Archived (Rule 0.4). A Live item with no days reads
 * "Approved · not showing — buy days" before its first pack (Rule 2.5.1) and "Live · not showing — buy days"
 * once a pack has run out (Rule 6.2.2.2).
 */
export function itemStatusBadge(i: Pick<ItemBase, "state" | "daysExhausted" | "daysBought" | "checkFailure">): { label: string; tone: BadgeTone } {
  if (i.daysExhausted && (i.state === "LIVE" || i.state === "SCHEDULED")) {
    return (i.daysBought ?? 0) > 0 ? { label: "Live · not showing — buy days", tone: "warning" } : { label: "Approved · not showing — buy days", tone: "warning" };
  }
  // The API's own statuses: a sent-back post is a Draft with the reviewer's reason (Declined); PENDING is waiting for review.
  if (i.checkFailure && (i.state === "DRAFT" || i.state === "PENDING")) return { label: "Declined · fix and resubmit", tone: "danger" };
  if (i.state === "PENDING") return { label: "Pending review", tone: "info" };
  const map: Record<ItemState, { label: string; tone: BadgeTone }> = {
    DRAFT: { label: "Draft", tone: "neutral" },
    PENDING: { label: "Pending review", tone: "info" },
    SCHEDULED: { label: "Scheduled", tone: "navy" },
    LIVE: { label: "Live", tone: "success" },
    CANCELLED: { label: "Cancelled", tone: "neutral" },
    ENDED: { label: "Ended", tone: "neutral" },
    ARCHIVED: { label: "Past", tone: "neutral" },
    DELETED: { label: "Deleted", tone: "danger" },
    REMOVED: { label: "Declined", tone: "danger" },
  };
  return map[i.state];
}

/** AU 4.4 groups, in order. Deleted items never show anywhere (Rule 6.2.1). */
export const STATE_GROUPS: { state: ItemState; label: string }[] = [
  { state: "DRAFT", label: "Draft" },
  { state: "PENDING", label: "Pending review" },
  { state: "SCHEDULED", label: "Scheduled" },
  { state: "LIVE", label: "Live" },
  { state: "CANCELLED", label: "Cancelled" },
  { state: "ENDED", label: "Ended" },
  { state: "REMOVED", label: "Declined" },
  { state: "ARCHIVED", label: "Past" },
];

/** Flags as the owner is told about them (Rule 6.4.2); the public never sees a flag. */
export const FLAG_NOTICE: Record<NonNullable<ItemBase["flags"]>[number], { tone: "info" | "warning" | "danger"; text: string }> = {
  CHECKING: { tone: "info", text: "Checking… Our safety check provider is down, so this is held. No days are used while it waits." },
  UNDER_REVIEW: { tone: "info", text: "Under review after reports. It stays fully visible. End, Cancel, Delete and Duplicate are locked until a decision is made." },
  EMERGENCY_HIDDEN: { tone: "danger", text: "Hidden while it is reviewed after reports. Its days are paused. End, Cancel, Delete and Duplicate are locked until a decision is made." },
  RULE_HIDDEN: { tone: "warning", text: "Hidden because a word list changed. Its days are paused. You can publish a corrected copy now; its unused days move to the copy." },
  LINK_HIDDEN: { tone: "danger", text: "Hidden because a link in it is dead or unsafe. Its days keep running. It comes back by itself once the link works." },
};

/** AU 5.5 / EV 5.5 / OF 5.5 / BO 5.5: the hint on the greyed Edit button of a Scheduled or Live item. */
export function liveEditHint(kind: ItemBase["kind"]) {
  if (kind === "OPPORTUNITY") return "Live posts can't be edited. End it and duplicate to make changes.";
  return `Live ${kind === "EVENT" ? "events" : kind === "OFFER" ? "offers" : "auctions"} can't be edited. Cancel it and duplicate to make changes.`;
}
