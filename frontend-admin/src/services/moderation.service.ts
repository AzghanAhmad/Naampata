import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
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
  RuleHiddenItem,
  WatchEntry,
} from "@/types/moderation";
import { ACTION_LABELS } from "@/constants/reasons";
import { delay, fail } from "./mock/delay";
import * as db from "./mock/moderation";
import { findAccount } from "./mock/catalog";
import { recordAudit } from "./mock/audit";
import { currentActor } from "./mock/helpers";
import { affiliatesService } from "./affiliates.service";
import { settings } from "./mock/settings";
import { effectivePermissions, useSessionStore } from "@/stores/session.store";

/** COPYRIGHT_RESTORE_HOLD_DAYS is read when the card is served, so a Super Admin's change reaches open appeals (R27). */
function withHold(a: AppealItem): AppealItem {
  if (!a.copyright) return a;
  return { ...a, copyright: { ...a.copyright, holdWeekdays: Number(settings.find((s) => s.key === "COPYRIGHT_RESTORE_HOLD_DAYS")?.value ?? 12) } };
}

/** Actions each queue may ever offer (AP 4.2, AP 4.4). The card narrows further by state. */
const QUEUE_ACTIONS: Record<QueueName, ModerationAction[]> = {
  review: ["clear", "remove", "restore", "record_violation", "remove_reply", "escalate_csam"],
  appeals: ["uphold", "overturn", "complainant_court"],
  held: ["release", "refuse"],
  bans: ["confirm_ban", "reject_ban"],
  csam: ["csam_confirm", "csam_clear"],
  dead_links: ["dead_link_remove", "leave_hidden"],
  rule_hidden: ["clear", "remove"],
};

const SELF_APPEAL_COOLING_MS = 24 * 3_600_000;

function oldestFirst<T>(list: T[], at: (t: T) => string): T[] {
  return [...list].sort((a, b) => at(a).localeCompare(at(b)));
}

function removeById<T extends { id: string }>(list: T[], id: string): T | undefined {
  const idx = list.findIndex((x) => x.id === id);
  return idx >= 0 ? list.splice(idx, 1)[0] : undefined;
}

function findInQueue(queue: QueueName, id: string): { id: string } | undefined {
  const lists: Record<QueueName, { id: string }[]> = {
    review: db.reviewQueue,
    appeals: db.appeals,
    held: db.heldItems,
    bans: db.banConfirmations,
    csam: db.csamFlags,
    dead_links: db.deadLinks,
    rule_hidden: db.ruleHidden,
  };
  return lists[queue].find((x) => x.id === id);
}

function applyDecision(input: DecisionInput): string | null {
  const actor = currentActor();
  const { queue, itemId, action } = input;

  if (queue === "appeals") {
    const appeal = db.appeals.find((a) => a.id === itemId);
    if (!appeal) return null;
    // Rulebook 3.10.2: never decide an appeal against your own decision, except the solo-operator case.
    if (appeal.originalAdminId === actor.id && !appeal.soloOperatorCase) return "You made the original decision, so another admin must decide this appeal.";
    // Rulebook 14.6.1: an affiliate appeal is decided only with the affiliate key; any other appeal only with the moderator key.
    const held = effectivePermissions(useSessionStore.getState());
    if (action !== "complainant_court" && !held.includes(appeal.affiliate ? "DECIDE_AFFILIATE_APPEAL" : "DECIDE_APPEAL")) return "Your roles cannot decide this appeal.";
    if (action === "complainant_court") {
      if (!appeal.copyright) return "Only a copyright appeal has this mark.";
      appeal.copyright.wentToCourt = { at: new Date().toISOString(), reason: input.reason, by: actor.name };
      return null;
    }
    if (appeal.affiliate && (action === "uphold" || action === "overturn")) affiliatesService.applyAppealOutcome(appeal.affiliate, action);
    if (appeal.soloOperatorCase && Date.now() - new Date(appeal.decidedAt).getTime() < SELF_APPEAL_COOLING_MS) {
      return "The 24-hour cooling period has not passed yet (Rulebook 3.10.3).";
    }
    removeById(db.appeals, itemId);
    if (action === "overturn" && appeal.purchaseBlock) {
      const acc = findAccount(appeal.accountId);
      if (acc) acc.purchaseBlocked = false;
    }
  } else if (queue === "csam") {
    const flag = removeById(db.csamFlags, itemId);
    if (flag && action === "csam_clear") {
      // AP 3.8: a false match returns to the normal review queue as a non-CSAM item; suspension lifts.
      const acc = findAccount(flag.accountId);
      if (acc) acc.state = "active";
      db.reviewQueue.push({
        id: `rv-from-${flag.id}`,
        feature: "offer",
        title: "Item returned from CSAM queue (false match)",
        threshold: "A",
        countryCode: acc?.countryCode ?? "",
        city: acc?.city ?? "—",
        accountId: flag.accountId,
        accountName: acc?.displayName ?? flag.accountId,
        accountAgeDays: 0,
        trustScore: acc?.trustScore ?? 0,
        priorViolations: 0,
        reports: [],
        enteredAt: new Date().toISOString(),
        visibility: "emergency_hidden",
        fields: [{ label: "Note", value: "Stays hidden until a Content Moderator decides. Days used while blocked are added back." }],
        targetHref: `/accounts/${flag.accountId}`,
      });
    }
    if (flag && action === "csam_confirm") {
      const acc = findAccount(flag.accountId);
      if (acc) acc.state = "suspended";
    }
  } else if (queue === "review") {
    const item = removeById(db.reviewQueue, itemId);
    if (item && action === "escalate_csam") {
      db.csamFlags.push({ id: `cs-from-${item.id}`, flaggedAt: new Date().toISOString(), provider: "Escalated by moderator", matchScore: 0, accountId: item.accountId });
    }
  } else if (queue === "held") {
    removeById(db.heldItems, itemId);
  } else if (queue === "bans") {
    const ban = removeById(db.banConfirmations, itemId);
    const acc = ban ? findAccount(ban.accountId) : undefined;
    if (acc) acc.state = action === "reject_ban" ? "active" : "suspended";
  } else if (queue === "dead_links") {
    removeById(db.deadLinks, itemId);
  } else if (queue === "rule_hidden") {
    removeById(db.ruleHidden, itemId);
  }
  return null;
}

export const moderationService = {
  async reviewQueue(filters: ReviewFilters): Promise<ReviewQueueItem[]> {
    if (useMocks) {
      const filtered = db.reviewQueue.filter(
        (i) => (!filters.feature || i.feature === filters.feature) && (!filters.threshold || i.threshold === filters.threshold) && (!filters.country || i.countryCode === filters.country),
      );
      // Copyright complaints enter at the top whatever their weight (Rulebook 3.8.12); the rest oldest first.
      const copyright = filtered.filter((i) => i.copyright);
      const rest = oldestFirst(filtered.filter((i) => !i.copyright), (i) => i.enteredAt);
      return delay([...copyright, ...rest]);
    }
    return api.get<ReviewQueueItem[]>("/admin/queues/review", { query: { ...filters } });
  },

  async appeals(): Promise<AppealItem[]> {
    if (useMocks) return delay(oldestFirst(db.appeals, (a) => a.filedAt).map(withHold));
    return api.get<AppealItem[]>("/admin/queues/appeals");
  },

  async appeal(id: string): Promise<AppealItem> {
    if (useMocks) {
      const appeal = db.appeals.find((a) => a.id === id);
      return appeal ? delay(withHold(appeal)) : fail(404, "NOT_FOUND", "This appeal is no longer open.");
    }
    return api.get<AppealItem>(`/admin/queues/appeals/${id}`);
  },

  async held(): Promise<HeldItem[]> {
    if (useMocks) return delay(oldestFirst(db.heldItems, (h) => h.heldSince));
    return api.get<HeldItem[]>("/admin/queues/held");
  },

  async bans(): Promise<BanConfirmation[]> {
    if (useMocks) {
      // Rulebook 3.11.5: a case past 72 hours stays at the top of the list.
      const sorted = oldestFirst(db.banConfirmations, (b) => b.suspendedAt);
      return delay([...sorted.filter((b) => b.autoLiftedAt), ...sorted.filter((b) => !b.autoLiftedAt)]);
    }
    return api.get<BanConfirmation[]>("/admin/queues/bans");
  },

  async csam(): Promise<CsamFlag[]> {
    if (useMocks) {
      recordAudit({ action: "CSAM queue opened", target: "CSAM Queue" });
      return delay(oldestFirst(db.csamFlags, (c) => c.flaggedAt));
    }
    return api.get<CsamFlag[]>("/admin/queues/csam");
  },

  async deadLinks(): Promise<DeadLinkItem[]> {
    if (useMocks) return delay(oldestFirst(db.deadLinks, (d) => d.brokenSince));
    return api.get<DeadLinkItem[]>("/admin/queues/dead-links");
  },

  async ruleHidden(): Promise<RuleHiddenItem[]> {
    if (useMocks) return delay(oldestFirst(db.ruleHidden, (r) => r.hiddenAt));
    return api.get<RuleHiddenItem[]>("/admin/queues/rule-hidden");
  },

  async watchList(): Promise<WatchEntry[]> {
    if (useMocks) return delay([...db.watchList].sort((a, b) => b.detectedAt.localeCompare(a.detectedAt)));
    return api.get<WatchEntry[]>("/admin/queues/watch");
  },

  async counts(): Promise<QueueCounts> {
    if (useMocks) {
      return delay(
        {
          review: db.reviewQueue.length,
          appeals: db.appeals.length,
          held: db.heldItems.length,
          bans: db.banConfirmations.length,
          csam: db.csamFlags.length,
          deadLinks: db.deadLinks.length,
          ruleHidden: db.ruleHidden.length,
          watch: db.watchList.length,
        },
        150,
      );
    }
    return api.get<QueueCounts>("/admin/queues/counts");
  },

  /** One item, one decision, one log entry (AP 4.4). No bulk endpoint exists. */
  async decide(input: DecisionInput): Promise<void> {
    if (useMocks) {
      if (!QUEUE_ACTIONS[input.queue].includes(input.action)) return fail(422, "INVALID_ACTION", "This action is not available for this item.");
      if (!input.reason) return fail(422, "REASON_REQUIRED", "Choose a reason.");
      if (db.raceItems.has(input.itemId)) {
        db.raceItems.delete(input.itemId);
        removeById(db.reviewQueue, input.itemId);
        return fail(409, "ALREADY_DECIDED", "Already decided by another admin");
      }
      if (!findInQueue(input.queue, input.itemId)) return fail(409, "ALREADY_DECIDED", "Already decided by another admin");
      const refusal = applyDecision(input);
      if (refusal) return fail(403, "NOT_ALLOWED", refusal);
      recordAudit({ action: ACTION_LABELS[input.action], target: `${input.queue} ${input.itemId}`, oldValue: "Open", newValue: "Decided", reason: input.reason, note: input.note });
      return delay(undefined, 400);
    }
    return api.post<void>(`/admin/queues/${input.queue}/${input.itemId}/decision`, input);
  },
};
