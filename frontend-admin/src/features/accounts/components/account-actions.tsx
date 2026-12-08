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

/** The two actions the API supports, each behind its own key. */
const KEY: Partial<Record<AccountActionKind, PermissionKey>> = {
  suspend: "user.suspend",
  unsuspend: "user.activate",
  end_sessions: "user.suspend",
  restrict_requests: "user.suspend",
  lift_requests_restriction: "user.activate",
};

const EFFECT: Partial<Record<AccountActionKind, string>> = {
  suspend: "The person is signed out everywhere and cannot sign in until a suspension is lifted. They are told by notification.",
  unsuspend: "The account becomes Active again (or Unverified if the email was never confirmed).",
  end_sessions: "Every device the person is signed in on is signed out. They can sign in again with their password.",
  restrict_requests: "The person cannot post new Requests until the restriction is lifted. They are told by notification.",
  lift_requests_restriction: "The person can post Requests again.",
};

/** AP 4.6: suspend, lift a suspension, end sessions, restrict Requests. Each needs a reason and is logged. */
export function AccountActions({ account }: { account: AccountDetail }) {
  const held = usePermissions();
  const reasonsFor = useReasonLists();
  const [active, setActive] = useState<AccountActionKind | null>(null);
  const action = useAccountAction(account.id, () => setActive(null));

  // Deleted and deletion-pending accounts have no actions at all: nobody can restore them (AL 6.4).
  const closed = account.state === "deletion_pending" || account.state === "deleted";
  const available: AccountActionKind[] = closed ? [] : [account.state === "suspended" ? "unsuspend" : "suspend", "end_sessions", account.requestsRestricted ? "lift_requests_restriction" : "restrict_requests"];
  const allowed = available.filter((k) => {
    const key = KEY[k];
    return key !== undefined && held.includes(key);
  });
  if (allowed.length === 0) return null;

  return (
    <Card>
      <CardHeader title="Actions" description="Each needs a reason and is logged." />
      <CardBody className="flex flex-col gap-2">
        {allowed.map((k) => (
          <Button key={k} variant={k === "suspend" || k === "restrict_requests" ? "danger" : "outline"} onClick={() => setActive(k)} className="justify-start">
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
          tone={active === "suspend" || active === "restrict_requests" ? "danger" : "default"}
          pending={action.isPending}
          onConfirm={(v) => action.mutate({ accountId: account.id, kind: active, reason: v.reason, note: v.note || undefined })}
        />
      )}
    </Card>
  );
}
