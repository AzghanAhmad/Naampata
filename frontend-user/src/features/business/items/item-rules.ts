import type { BadgeTone } from "@/components/ui";
import type { ItemBase, ItemState } from "@/types/item";

/** Every state that is not final can be edited: Draft (incl. declined), Pending, Scheduled and Live. Ended, cancelled, past, declined-for-good and deleted ones are duplicated instead. */
export const canEdit = (i: Pick<ItemBase, "state">) => i.state === "DRAFT" || i.state === "PENDING" || i.state === "SCHEDULED" || i.state === "LIVE";

/** An item that has already been approved: material edits send it back for review. */
export const isApproved = (i: Pick<ItemBase, "state">) => i.state === "LIVE" || i.state === "SCHEDULED";

export const REVIEW_WARNING = "If a change is held for review (by our automatic checks, or because every post needs approval right now), the post stays hidden until it is cleared; your paid days are kept.";

const SAFE_VALUE_KEYS = ["price", "priceText", "bookingLink", "joinLink", "contactLink", "link", "website", "phone", "whatsapp", "contact"];
const SAFE_AUCTION_KEYS = ["biddingLink", "viewingTimes", "howToTakePart", "terms", "startingPrice"];
const differs = (a: unknown, b: unknown) => JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);

/** Mirrors the server: true when this edit changes a material field (title, category, dates, place, core terms), so a Live item goes back to review. */
export function needsReview(patchIn: object, beforeIn: object): boolean {
  const patch = patchIn as Record<string, unknown>;
  const before = beforeIn as Record<string, unknown>;
  if (["title", "category", "reach", "visibleFrom", "startsAt", "endsAt", "delivery", "venue", "farCityDeclaration"].some((k) => k in patch && differs(patch[k], before[k]))) return true;
  const unsafe = (a: Record<string, unknown> | undefined, b: Record<string, unknown> | undefined, safe: string[]) => [...new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])].some((k) => !safe.includes(k) && differs(a?.[k], b?.[k]));
  if ("details" in patch && unsafe(patch.details as Record<string, unknown> | undefined, before.details as Record<string, unknown> | undefined, SAFE_VALUE_KEYS)) return true;
  if ("auction" in patch && unsafe(patch.auction as Record<string, unknown> | undefined, before.auction as Record<string, unknown> | undefined, SAFE_AUCTION_KEYS)) return true;
  return false;
}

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
