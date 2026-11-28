import { api } from "@/lib/api-client";
import type {
  AppealItem,
  BanConfirmation,
  CsamFlag,
  DeadLinkItem,
  DecisionInput,
  HeldItem,
  ModerationAction,
  QueueCounts,
  QueueName,
  ReviewFilters,
  ReviewQueueItem,
  ReviewQueuePage,
  RuleHiddenItem,
  WatchEntry,
} from "@/types/moderation";
import { delay, fail } from "./mock/delay";
import * as db from "./mock/moderation";
import {
  featureOfTarget,
  reasonLabel,
  reviewItemId,
  row,
  targetHref,
  type AppealStatus,
  type BackendActor,
  type BackendUserRef,
  type ListingKind,
  type ReportReason,
  type ReportStatus,
  type ReportTargetType,
  type ReviewStatus,
} from "./admin-mappers";

/* ------------------------------------------------------------------------------------------------
 * What the API returns (backend/src/reports, appeals, reviews, admin)
 * ---------------------------------------------------------------------------------------------- */

interface ReportRow {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  status: ReportStatus;
  weight: number;
  note: string | null;
  createdAt: string;
  reporter?: BackendUserRef | null;
  assignedTo?: BackendActor | null;
}

interface ReportDetail extends ReportRow {
  target: { type: ReportTargetType; id: string; status: string | null; label: string; removed: boolean } | null;
}

interface BusinessRecord {
  id: string;
  ownerId: string;
  name: string;
  location: { countryCode: string; cityName: string } | null;
}

interface ListingRecord {
  id: string;
  kind: ListingKind;
  title: string;
  business: { id: string; name: string; ownerId?: string; location: { countryCode: string; cityName: string } | null };
}

interface AppealRow {
  id: string;
  targetType: Exclude<ReportTargetType, "USER">;
  targetId: string;
  status: AppealStatus;
  text: string;
  createdAt: string;
  appellant: BackendUserRef;
  originalReasonVisible: boolean;
  originalReason: string | null;
  daysWaiting: number;
  evidence?: { id: string; url: string; note?: string | null }[];
  target?: { type: ReportTargetType; id: string; status: string | null; label: string } | null;
}

interface ReviewRow {
  id: string;
  rating: number;
  body: string | null;
  status: ReviewStatus;
  createdAt: string;
  author: { id: string; displayName: string };
  business: { id: string; name: string } | null;
  listing: { id: string; title: string } | null;
}

interface Dashboard {
  openReports: number;
  openAppeals: number;
  openSupportTickets: number;
  businessesPendingApproval: number;
  reviewsChecking: number;
}

/* ------------------------------------------------------------------------------------------------
 * Review queue = open reports
 * ---------------------------------------------------------------------------------------------- */

const REPORT_QUEUE_LIMIT = 20;

/** The panel's "feature" filter means a kind of target in the API. */
function targetTypeOfFeature(feature?: string): ReportTargetType | "NONE" | undefined {
  if (!feature) return undefined;
  if (feature === "listing") return "BUSINESS";
  if (feature === "review") return "REVIEW";
  if (["offer", "event", "auction", "opportunity"].includes(feature)) return "LISTING";
  return "NONE"; // requests and chats do not exist in the API
}

interface TargetFacts {
  kind?: ListingKind;
  ownerId: string;
  ownerLabel: string;
  city: string;
  countryCode: string;
}

/** One light lookup per card so the queue can show where the item is and who owns it. A failed lookup only leaves those facts blank. */
async function targetFacts(type: ReportTargetType, id: string): Promise<TargetFacts> {
  const blank: TargetFacts = { ownerId: "", ownerLabel: "", city: "—", countryCode: "" };
  try {
    if (type === "BUSINESS") {
      const b = await api.get<BusinessRecord>(`/businesses/${id}`);
      return { ownerId: b.ownerId, ownerLabel: "Business owner", city: b.location?.cityName ?? "—", countryCode: b.location?.countryCode ?? "" };
    }
    if (type === "LISTING") {
      const l = await api.get<ListingRecord>(`/listings/${id}`);
      return {
        kind: l.kind,
        ownerId: l.business.ownerId ?? "",
        ownerLabel: l.business.name,
        city: l.business.location?.cityName ?? "—",
        countryCode: l.business.location?.countryCode ?? "",
      };
    }
  } catch {
    return blank;
  }
  return blank;
}

async function reportToCard(r: ReportRow): Promise<ReviewQueueItem> {
  const detail = await api.get<ReportDetail>(`/reports/${r.id}`);
  const t = detail.target;
  const facts = await targetFacts(r.targetType, r.targetId);
  const label = t?.label ?? "Item no longer available";
  const feature = featureOfTarget(r.targetType, facts.kind);
  return {
    id: r.id,
    feature,
    title: label,
    threshold: "A",
    countryCode: facts.countryCode,
    city: facts.city,
    accountId: facts.ownerId,
    accountName: facts.ownerLabel || "Owner",
    accountAgeDays: 0,
    trustScore: 0,
    priorViolations: 0,
    reports: [],
    enteredAt: r.createdAt,
    visibility: t?.removed ? "removed" : "visible",
    fields: [
      row("Reason reported", reasonLabel(r.reason)),
      row("Reporter's note", r.note),
      row("Item status", t?.status ? t.status.toLowerCase() : "—"),
      row("Report weight", r.weight),
    ],
    report: {
      status: r.status,
      assignedTo: r.assignedTo?.name ?? null,
      reporter: r.reporter?.displayName ?? (r.reporter === null ? "Guest" : null),
      note: r.note,
      targetStatus: t?.status ?? null,
    },
    targetHref: targetHref(r.targetType, r.targetId),
  };
}

const ACTION_TO_API: Partial<Record<ModerationAction, "CLEAR" | "REMOVE" | "RESTORE" | "RECORD_VIOLATION" | "ESCALATE">> = {
  clear: "CLEAR",
  remove: "REMOVE",
  restore: "RESTORE",
  record_violation: "RECORD_VIOLATION",
  escalate_csam: "ESCALATE",
};

/** The actions the API queues can take (the rest belong to queues that have no backend yet). */
const REPORT_QUEUE_ACTIONS: ModerationAction[] = ["clear", "remove", "restore", "record_violation", "escalate_csam"];

/* ------------------------------------------------------------------------------------------------
 * Appeals
 * ---------------------------------------------------------------------------------------------- */

async function appealToItem(a: AppealRow): Promise<AppealItem> {
  const kind = a.targetType === "LISTING" ? (await targetFacts("LISTING", a.targetId)).kind : undefined;
  const label = a.target?.label ?? "Item no longer available";
  const hidden = !a.originalReasonVisible;
  return {
    id: a.id,
    feature: featureOfTarget(a.targetType, kind),
    title: `Appeal: ${label}`,
    snapshot: [row("Item", label), row("Item status now", a.target?.status ? a.target.status.toLowerCase() : "—"), row("Appeal status", a.status.replace("_", " ").toLowerCase())],
    appealText: a.text,
    filedAt: a.createdAt,
    accountId: a.appellant.id,
    accountName: a.appellant.displayName,
    originalAction: "remove",
    originalReason: a.originalReason ?? "—",
    // The API never names the original decider. When it hides the reason, the viewer made the decision: the API then decides
    // whether another moderator is needed, so the buttons stay enabled and its refusal text is shown.
    originalAdminId: "",
    originalAdminName: "—",
    decidedAt: "1970-01-01T00:00:00.000Z",
    soloOperatorCase: hidden,
    evidence: a.evidence ?? [],
    status: a.status,
    targetHref: targetHref(a.targetType, a.targetId),
  };
}

const OPEN_APPEAL_STATUSES: AppealStatus[] = ["SUBMITTED", "UNDER_REVIEW"];

/* ------------------------------------------------------------------------------------------------
 * NO BACKEND YET: held, bans, csam, dead links and watch list have no endpoints. They keep their mock lists.
 * ---------------------------------------------------------------------------------------------- */

function oldestFirst<T>(list: T[], at: (t: T) => string): T[] {
  return [...list].sort((a, b) => at(a).localeCompare(at(b)));
}

function removeById<T extends { id: string }>(list: T[], id: string): T | undefined {
  const idx = list.findIndex((x) => x.id === id);
  return idx >= 0 ? list.splice(idx, 1)[0] : undefined;
}

type MockQueue = "held" | "bans" | "csam" | "dead_links";
const MOCK_QUEUE_ACTIONS: Record<MockQueue, ModerationAction[]> = {
  held: ["release", "refuse"],
  bans: ["confirm_ban", "reject_ban"],
  csam: ["csam_confirm", "csam_clear"],
  dead_links: ["dead_link_remove", "leave_hidden"],
};

function mockList(queue: MockQueue): { id: string }[] {
  return { held: db.heldItems, bans: db.banConfirmations, csam: db.csamFlags, dead_links: db.deadLinks }[queue];
}

function isMockQueue(queue: QueueName): queue is MockQueue {
  return queue === "held" || queue === "bans" || queue === "csam" || queue === "dead_links";
}

export const moderationService = {
  /** Open reports, oldest first, one card per report. Decisions go to POST /reports/:id/actions. */
  async reviewQueue(filters: ReviewFilters): Promise<ReviewQueuePage> {
    const page = filters.page ?? 1;
    const targetType = targetTypeOfFeature(filters.feature);
    if (targetType === "NONE") return { items: [], total: 0, page: 1, totalPages: 1 };
    const result = await api.page<ReportRow>("/reports", {
      query: { status: filters.status ?? "OPEN", targetType, page, limit: REPORT_QUEUE_LIMIT, sortOrder: "asc" },
    });
    let items = await Promise.all(result.items.map(reportToCard));
    // The API filters by kind of target; the kind of listing (offer, event ...) is only known after the lookup.
    if (filters.feature && ["offer", "event", "auction", "opportunity"].includes(filters.feature)) items = items.filter((i) => i.feature === filters.feature);
    return { items, total: result.meta.total, page: result.meta.page, totalPages: result.meta.totalPages };
  },

  /** Take a report: assigns it to me and starts the review. */
  async startReport(id: string): Promise<void> {
    await api.patch(`/reports/${id}`, { assignToMe: true, status: "UNDER_REVIEW" });
  },

  async appeals(): Promise<AppealItem[]> {
    const lists = await Promise.all(OPEN_APPEAL_STATUSES.map((status) => api.page<AppealRow>("/appeals", { query: { status, limit: 50, sortOrder: "asc" } })));
    const rows = lists.flatMap((l) => l.items).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    // The list has no item name; the detail does. One call per appeal, at most 100.
    const details = await Promise.all(rows.map((r) => api.get<AppealRow>(`/appeals/${r.id}`)));
    return Promise.all(details.map(appealToItem));
  },

  async appeal(id: string): Promise<AppealItem> {
    return appealToItem(await api.get<AppealRow>(`/appeals/${id}`));
  },

  /** Take an appeal: assigns it to me and starts the review. */
  async startAppeal(id: string): Promise<void> {
    await api.patch(`/appeals/${id}`, { assignToMe: true, startReview: true });
  },

  // NO BACKEND YET: held items (outages, profile-change holds, held deletions) are not modelled by the API.
  async held(): Promise<HeldItem[]> {
    return delay(oldestFirst(db.heldItems, (h) => h.heldSince));
  },

  // NO BACKEND YET: Tier-1 ban confirmations are not modelled by the API.
  async bans(): Promise<BanConfirmation[]> {
    const sorted = oldestFirst(db.banConfirmations, (b) => b.suspendedAt);
    return delay([...sorted.filter((b) => b.autoLiftedAt), ...sorted.filter((b) => !b.autoLiftedAt)]);
  },

  // NO BACKEND YET: there is no CSAM scanning or CSAM queue in the API.
  async csam(): Promise<CsamFlag[]> {
    return delay(oldestFirst(db.csamFlags, (c) => c.flaggedAt));
  },

  // NO BACKEND YET: the API has no link checker, so no dead-link queue (only the DEAD_LINK_HUMAN_DAYS setting).
  async deadLinks(): Promise<DeadLinkItem[]> {
    return delay(oldestFirst(db.deadLinks, (d) => d.brokenSince));
  },

  /** Rule-hidden = reviews the word filter held in CHECKING. They stay hidden until an admin restores or removes them. */
  async ruleHidden(): Promise<RuleHiddenItem[]> {
    const page = await api.page<ReviewRow>("/admin/reviews", { query: { status: "CHECKING", limit: 50, sortOrder: "asc", sortBy: "createdAt" } });
    return page.items.map((r) => ({
      id: r.id,
      feature: "review" as const,
      itemTitle: `${r.rating} star review${r.body ? `: ${r.body.slice(0, 80)}` : ""}`,
      // The API does not say which word matched.
      matchedEntry: "",
      listName: "review word filter",
      hiddenAt: r.createdAt,
      accountId: r.author.id,
      targetHref: `/items/${reviewItemId(r.id)}`,
    }));
  },

  // NO BACKEND YET: the watch list (fraud-pattern detections) is not modelled by the API.
  async watchList(): Promise<WatchEntry[]> {
    return delay([...db.watchList].sort((a, b) => b.detectedAt.localeCompare(a.detectedAt)));
  },

  async counts(): Promise<QueueCounts> {
    const d = await api.get<Dashboard>("/admin/dashboard");
    return {
      review: d.openReports,
      appeals: d.openAppeals,
      held: db.heldItems.length,
      bans: db.banConfirmations.length,
      csam: db.csamFlags.length,
      deadLinks: db.deadLinks.length,
      ruleHidden: d.reviewsChecking,
      watch: db.watchList.length,
    };
  },

  /** One item, one decision, one log entry (AP 4.4). No bulk endpoint exists. */
  async decide(input: DecisionInput): Promise<void> {
    const { queue, itemId, action, reason } = input;
    const note = input.note?.trim() || undefined;
    if (!reason) return fail(422, "REASON_REQUIRED", "Choose a reason.");

    if (queue === "review") {
      const apiAction = ACTION_TO_API[action];
      if (!apiAction || !REPORT_QUEUE_ACTIONS.includes(action)) return fail(422, "INVALID_ACTION", "This action is not available for this item.");
      await api.post(`/reports/${itemId}/actions`, { action: apiAction, reason, note });
      return;
    }
    if (queue === "appeals") {
      if (action !== "uphold" && action !== "overturn") return fail(422, "NOT_AVAILABLE", "This mark is not available: the API has no copyright appeals yet.");
      await api.post(`/appeals/${itemId}/decision`, { decision: action === "uphold" ? "UPHOLD" : "OVERTURN", reason, note });
      return;
    }
    if (queue === "rule_hidden") {
      if (action !== "restore" && action !== "remove") return fail(422, "INVALID_ACTION", "This action is not available for this item.");
      await api.post(`/reviews/${itemId}/moderate`, { action: action === "restore" ? "RESTORE" : "REMOVE", reason, note });
      return;
    }

    // NO BACKEND YET: the remaining queues only exist as mock lists.
    if (!isMockQueue(queue) || !MOCK_QUEUE_ACTIONS[queue].includes(action)) return fail(422, "INVALID_ACTION", "This action is not available for this item.");
    if (!mockList(queue).some((x) => x.id === itemId)) return fail(409, "ALREADY_DECIDED", "Already decided by another admin");
    removeById(mockList(queue), itemId);
    return delay(undefined, 400);
  },
};
