"use client";

import { useState } from "react";
import { Button, Tooltip } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { ACTION_EFFECTS, ACTION_LABELS } from "@/constants/reasons";
import { useReasonLists } from "@/hooks/use-reason-lists";
import { usePermissions } from "@/hooks/use-permission";
import type { ModerationAction, QueueName } from "@/types/moderation";
import type { PermissionKey } from "@/types/permission";
import { useDecide } from "../hooks/use-queues";

/** Which key each action needs (AP 6.2). */
const ACTION_PERMISSION: Record<ModerationAction, PermissionKey> = {
  clear: "report.resolve",
  remove: "report.resolve",
  restore: "report.resolve",
  record_violation: "report.resolve",
  remove_reply: "DECIDE_REVIEW",
  escalate_csam: "report.resolve",
  uphold: "appeal.review",
  overturn: "appeal.review",
  confirm_ban: "DECIDE_TIER1_BAN",
  reject_ban: "DECIDE_TIER1_BAN",
  release: "DECIDE_HELD",
  refuse: "DECIDE_HELD",
  dead_link_remove: "DECIDE_REVIEW",
  leave_hidden: "DECIDE_REVIEW",
  csam_confirm: "VIEW_CSAM",
  csam_clear: "VIEW_CSAM",
  complainant_court: "MARK_COMPLAINANT_COURT",
  approve_post: "listing.moderate",
  decline_post: "listing.moderate",
};

const DANGER: ModerationAction[] = ["complainant_court", "remove", "record_violation", "escalate_csam", "confirm_ban", "refuse", "dead_link_remove", "csam_confirm", "uphold", "decline_post"];

export interface ActionSpec {
  action: ModerationAction;
  /** Overrides the key, e.g. a held profile change needs DECIDE_PROFILE_CHANGE. */
  permission?: PermissionKey;
  disabledReason?: string;
}

/**
 * The buttons on one card. Callers pass ONLY the actions valid for the card's state (AP 4.4);
 * keys the admin lacks hide the button. No selection, no bulk.
 */
export function DecisionActions({
  queue,
  itemId,
  itemLabel,
  actions,
  noteRequired,
  noteLabel,
  onDecided,
}: {
  queue: QueueName;
  itemId: string;
  itemLabel: string;
  actions: ActionSpec[];
  noteRequired?: boolean;
  noteLabel?: string;
  onDecided?: () => void;
}) {
  const held = usePermissions();
  const reasonsFor = useReasonLists();
  const [active, setActive] = useState<ModerationAction | null>(null);
  const decide = useDecide(() => {
    setActive(null);
    onDecided?.();
  });
  const allowed = actions.filter((a) => held.includes(a.permission ?? ACTION_PERMISSION[a.action]));
  if (allowed.length === 0) return <p className="text-caption">Your roles cannot act on this item.</p>;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {allowed.map((a) => {
          const button = (
            <Button
              key={a.action}
              size="sm"
              variant={DANGER.includes(a.action) ? "outline" : a.action === "clear" || a.action === "release" || a.action === "overturn" || a.action === "approve_post" ? "navy" : "secondary"}
              className={DANGER.includes(a.action) ? "border-red-200 text-red-700 hover:bg-red-50" : undefined}
              disabled={Boolean(a.disabledReason)}
              onClick={() => setActive(a.action)}
            >
              {ACTION_LABELS[a.action]}
            </Button>
          );
          return a.disabledReason ? (
            <Tooltip key={a.action} content={a.disabledReason}>
              <span tabIndex={0}>{button}</span>
            </Tooltip>
          ) : (
            button
          );
        })}
      </div>
      {active && (
        <ReasonDialog
          open
          onClose={() => setActive(null)}
          title={`${ACTION_LABELS[active]}: ${itemLabel}`}
          description={ACTION_EFFECTS[active]}
          reasons={reasonsFor(`action:${active}`)}
          confirmLabel={`Confirm ${ACTION_LABELS[active].toLowerCase()}`}
          tone={DANGER.includes(active) ? "danger" : "default"}
          pending={decide.isPending}
          noteRequired={noteRequired}
          noteLabel={noteLabel}
          onConfirm={(v) => decide.mutate({ queue, itemId, action: active, reason: v.reason, note: v.note || undefined })}
        />
      )}
    </>
  );
}
