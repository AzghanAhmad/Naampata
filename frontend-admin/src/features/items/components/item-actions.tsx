"use client";

import { useState } from "react";
import { Button, Card, CardBody, CardHeader, Field, Input } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { ACTION_EFFECTS, ACTION_LABELS } from "@/constants/reasons";
import { useReasonLists } from "@/hooks/use-reason-lists";
import { usePermissions } from "@/hooks/use-permission";
import type { ItemDetail } from "@/types/item";
import type { ModerationAction } from "@/types/moderation";
import type { PermissionKey } from "@/types/permission";
import { useAdjustDays, useItemDecision } from "../hooks/use-items";

const KEY: Partial<Record<ModerationAction, PermissionKey>> = {
  clear: "DECIDE_REVIEW",
  remove: "DECIDE_REVIEW",
  restore: "DECIDE_REVIEW",
  record_violation: "RECORD_VIOLATION",
  escalate_csam: "ESCALATE_CSAM",
};

/** AP 4.8: the AP 4.4 actions that fit the item's state, plus Add/Remove days (Super Admin). */
function validActions(item: ItemDetail): ModerationAction[] {
  if (item.visibility === "removed") return [];
  if (item.visibility === "emergency_hidden") return ["restore", "remove", "escalate_csam"];
  if (item.visibility === "rule_hidden") return ["clear", "remove", "escalate_csam"];
  return ["remove", "record_violation", "escalate_csam"];
}

export function ItemActions({ item }: { item: ItemDetail }) {
  const held = usePermissions();
  const reasonsFor = useReasonLists();
  const [action, setAction] = useState<ModerationAction | null>(null);
  const [days, setDays] = useState<"add" | "remove" | null>(null);
  const [qty, setQty] = useState("1");
  const decide = useItemDecision(() => setAction(null));
  const adjust = useAdjustDays(() => setDays(null));

  const actions = validActions(item).filter((a) => held.includes(KEY[a] ?? "DECIDE_REVIEW"));
  const canDays = held.includes("ADJUST_DAYS") && item.type !== "review" && item.type !== "request";
  const quantity = Number(qty);
  const qtyError = !Number.isInteger(quantity) || quantity < 1 ? "Enter a whole number of days, 1 or more" : days === "remove" && quantity > item.daysLeft ? `Days cannot go below zero (${item.daysLeft} left)` : undefined;

  if (actions.length === 0 && !canDays) return null;
  return (
    <Card>
      <CardHeader title="Actions" description="One item, one decision, one log entry." />
      <CardBody className="flex flex-wrap gap-2">
        {actions.map((a) => (
          <Button key={a} variant={a === "remove" || a === "record_violation" || a === "escalate_csam" ? "danger" : "navy"} size="sm" onClick={() => setAction(a)}>
            {ACTION_LABELS[a]}
          </Button>
        ))}
        {canDays && (
          <>
            <Button size="sm" variant="outline" onClick={() => { setQty("1"); setDays("add"); }}>Add days</Button>
            <Button size="sm" variant="outline" onClick={() => { setQty("1"); setDays("remove"); }} disabled={item.daysLeft === 0}>Remove days</Button>
          </>
        )}
      </CardBody>
      {action && (
        <ReasonDialog
          open
          onClose={() => setAction(null)}
          title={`${ACTION_LABELS[action]}: ${item.title}`}
          description={ACTION_EFFECTS[action]}
          reasons={reasonsFor(`action:${action}`)}
          confirmLabel={`Confirm ${ACTION_LABELS[action].toLowerCase()}`}
          tone={action === "remove" || action === "record_violation" ? "danger" : "default"}
          pending={decide.isPending}
          onConfirm={(v) => decide.mutate({ itemId: item.id, action, reason: v.reason, note: v.note || undefined })}
        />
      )}
      {days && (
        <ReasonDialog
          open
          onClose={() => setDays(null)}
          title={days === "add" ? "Add days" : "Remove days"}
          description="Corrects an error on this one item. Never a grant or compensation (SP 11.3.1). The owner is notified."
          reasons={reasonsFor("days")}
          confirmLabel={days === "add" ? "Add days" : "Remove days"}
          tone={days === "remove" ? "danger" : "default"}
          pending={adjust.isPending}
          confirmDisabled={Boolean(qtyError)}
          onConfirm={(v) => adjust.mutate({ itemId: item.id, direction: days, quantity, reason: v.reason, note: v.note || undefined })}
        >
          <Field label="Quantity (days)" htmlFor="days-qty" required error={qtyError} hint={`${item.daysLeft} days left now`}>
            <Input id="days-qty" type="number" min={1} step={1} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} invalid={Boolean(qtyError)} />
          </Field>
        </ReasonDialog>
      )}
    </Card>
  );
}
