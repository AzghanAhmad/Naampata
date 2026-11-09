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
};

const EFFECT: Record<AccountActionKind, string> = {
  suspend: "A hand suspension has no end date; it lasts until a Super Admin lifts it. The listing is suspended with it.",
  unsuspend: "The account and its listing return to normal.",
  restrict_requests: "The account cannot post Requests until lifted (RQ 8.7).",
  lift_requests_restriction: "The account can post Requests again.",
  lift_purchase_block: "The account can buy again (SP 11.3).",
  end_sessions: "Every signed-in device is signed out at once.",
};

/** AP 4.6: only the four Super Admin actions. Never delete, change plan, phone or marketing choice. */
export function AccountActions({ account }: { account: AccountDetail }) {
  const held = usePermissions();
  const reasonsFor = useReasonLists();
  const [active, setActive] = useState<AccountActionKind | null>(null);
  const action = useAccountAction(() => setActive(null));

  const available: AccountActionKind[] = [
    account.state === "active" ? "suspend" : "unsuspend",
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
          <Button key={k} variant={k === "suspend" || k === "end_sessions" ? "danger" : "outline"} onClick={() => setActive(k)} className="justify-start">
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
          tone={active === "suspend" || active === "end_sessions" ? "danger" : "default"}
          pending={action.isPending}
          onConfirm={(v) => action.mutate({ accountId: account.id, kind: active, reason: v.reason, note: v.note || undefined })}
        />
      )}
    </Card>
  );
}
