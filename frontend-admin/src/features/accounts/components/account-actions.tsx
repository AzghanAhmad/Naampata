"use client";

import { useState } from "react";
import { Button, Card, CardBody, CardHeader } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { ACCOUNT_ACTION_LABELS } from "@/constants/reasons";
import { useReasonLists } from "@/hooks/use-reason-lists";
import { usePermissions } from "@/hooks/use-permission";
import type { AccountActionKind, AccountDetail } from "@/types/account";
import type { PermissionKey } from "@/types/permission";
import { useAccountAction } from "../hooks/use-accounts";

const KEY: Record<AccountActionKind, PermissionKey> = {
  suspend: "SUSPEND_ACCOUNT",
  unsuspend: "SUSPEND_ACCOUNT",
  restrict_requests: "MANAGE_REQUEST_RESTRICTION",
  lift_requests_restriction: "MANAGE_REQUEST_RESTRICTION",
  lift_purchase_block: "LIFT_PURCHASE_BLOCK",
  end_sessions: "END_SESSIONS",
  confirm_under_18: "CONFIRM_UNDER_18",
};

const EFFECT: Record<AccountActionKind, string> = {
  suspend: "A hand suspension has no end date; it lasts until a Super Admin lifts it. The listing is suspended with it.",
  unsuspend: "The account and its listing return to normal.",
  restrict_requests: "The account cannot post Requests until lifted (RQ 8.7).",
  lift_requests_restriction: "The account can post Requests again.",
  lift_purchase_block: "The account can buy again (SP 11.3).",
  end_sessions: "Every signed-in device is signed out at once.",
  confirm_under_18: "The account enters Deletion pending with no recovery window and follows the normal purge timeline (live systems within 60 days, backups within 90). Nobody can restore it. The email is not locked, so the person can join again at 18.",
};

/** AP 4.6: only the four Super Admin actions. Never delete, change plan, phone or marketing choice. */
export function AccountActions({ account }: { account: AccountDetail }) {
  const held = usePermissions();
  const reasonsFor = useReasonLists();
  const [active, setActive] = useState<AccountActionKind | null>(null);
  const action = useAccountAction(() => setActive(null));

  // A Deletion-pending account has no actions at all: nobody can restore it (AL 6.4).
  const pending = account.state === "deletion_pending";
  const available: AccountActionKind[] = pending ? [] : [
    account.state === "active" ? "suspend" : "unsuspend",
    ...(account.state === "suspended" && account.suspensionReason === "Under 18" ? (["confirm_under_18"] as const) : []),
    account.requestsRestricted ? "lift_requests_restriction" : "restrict_requests",
    ...(account.purchaseBlocked ? (["lift_purchase_block"] as const) : []),
    ...(account.sessions.length > 0 ? (["end_sessions"] as const) : []),
  ];
  const allowed = available.filter((k) => held.includes(KEY[k]));
  if (allowed.length === 0) return null;

  return (
    <Card>
      <CardHeader title="Actions" description="Each needs a reason and is logged." />
      <CardBody className="flex flex-col gap-2">
        {allowed.map((k) => (
          <Button key={k} variant={k === "suspend" || k === "end_sessions" || k === "confirm_under_18" ? "danger" : "outline"} onClick={() => setActive(k)} className="justify-start">
            {ACCOUNT_ACTION_LABELS[k]}
          </Button>
        ))}
      </CardBody>
      {active && (
        <ReasonDialog
          open
          onClose={() => setActive(null)}
          title={`${ACCOUNT_ACTION_LABELS[active]}: ${account.displayName}`}
          description={EFFECT[active]}
          reasons={reasonsFor(`account:${active}`)}
          confirmLabel={ACCOUNT_ACTION_LABELS[active]}
          tone={active === "suspend" || active === "end_sessions" || active === "confirm_under_18" ? "danger" : "default"}
          pending={action.isPending}
          onConfirm={(v) => action.mutate({ accountId: account.id, kind: active, reason: v.reason, note: v.note || undefined })}
        />
      )}
    </Card>
  );
}
