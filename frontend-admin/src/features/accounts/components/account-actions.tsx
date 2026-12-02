"use client";

import { useId, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button, Card, CardBody, CardHeader, Field, Input, Modal, Textarea } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { ACCOUNT_ACTION_LABELS } from "@/constants/reasons";
import { useReasonLists } from "@/hooks/use-reason-lists";
import { usePermissions } from "@/hooks/use-permission";
import { fieldErrors } from "@/lib/api-client";
import type { AccountActionKind, AccountDetail } from "@/types/account";
import type { PermissionKey } from "@/types/permission";
import { useAccountAction, useEditAccount } from "../hooks/use-accounts";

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

const editSchema = z.object({
  displayName: z.string().trim().min(2, "At least 2 characters").max(60, "At most 60 characters"),
  countryCode: z
    .string()
    .trim()
    .refine((v) => v === "" || /^[A-Za-z]{2}$/.test(v), "Two letters, for example US"),
  reason: z.string().trim().min(3, "Say why (at least 3 characters)").max(500),
});
type EditForm = z.infer<typeof editSchema>;

/** Corrections only: display name and country. Contact details, plan and marketing choice are never editable here (AP 4.6). */
function EditDialog({ account, onClose }: { account: AccountDetail; onClose: () => void }) {
  const formId = useId();
  const edit = useEditAccount(account.id, onClose);
  const { register, handleSubmit, setError, formState } = useForm<EditForm>({
    resolver: zodResolver(editSchema),
    defaultValues: { displayName: account.displayName, countryCode: account.countryCode ?? "", reason: "" },
  });
  const submit = (v: EditForm) => {
    const changes = { displayName: v.displayName !== account.displayName ? v.displayName : undefined, countryCode: v.countryCode && v.countryCode.toUpperCase() !== account.countryCode ? v.countryCode : undefined };
    if (!changes.displayName && !changes.countryCode) {
      setError("displayName", { message: "Change the name or the country first" });
      return;
    }
    edit.mutate(
      { accountId: account.id, ...changes, reason: v.reason },
      {
        onError: (e) => {
          for (const [field, message] of Object.entries(fieldErrors(e))) if (field in editSchema.shape) setError(field as keyof EditForm, { message });
        },
      },
    );
  };
  return (
    <Modal
      open
      onClose={edit.isPending ? () => undefined : onClose}
      title={`Correct details: ${account.displayName}`}
      description="Only the display name and country can be corrected. The change is logged with your reason."
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={edit.isPending}>Cancel</Button>
          <Button type="submit" form={formId} variant="navy" loading={edit.isPending}>Save correction</Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
        <Field label="Display name" htmlFor="acc-name" required error={formState.errors.displayName?.message}>
          <Input id="acc-name" maxLength={60} invalid={!!formState.errors.displayName} {...register("displayName")} />
        </Field>
        <Field label="Country code" htmlFor="acc-country" error={formState.errors.countryCode?.message} hint="Two letters, for example US">
          <Input id="acc-country" maxLength={2} className="uppercase" invalid={!!formState.errors.countryCode} {...register("countryCode")} />
        </Field>
        <Field label="Reason" htmlFor="acc-reason" required error={formState.errors.reason?.message}>
          <Textarea id="acc-reason" rows={3} maxLength={500} invalid={!!formState.errors.reason} {...register("reason")} />
        </Field>
      </form>
    </Modal>
  );
}

/** AP 4.6: suspend, lift a suspension, end sessions, restrict Requests, correct the name or country. Each needs a reason and is logged. */
export function AccountActions({ account }: { account: AccountDetail }) {
  const held = usePermissions();
  const reasonsFor = useReasonLists();
  const [active, setActive] = useState<AccountActionKind | null>(null);
  const [editing, setEditing] = useState(false);
  const action = useAccountAction(account.id, () => setActive(null));

  // Deleted and deletion-pending accounts have no actions at all: nobody can restore them (AL 6.4).
  const closed = account.state === "deletion_pending" || account.state === "deleted";
  const available: AccountActionKind[] = closed ? [] : [account.state === "suspended" ? "unsuspend" : "suspend", "end_sessions", account.requestsRestricted ? "lift_requests_restriction" : "restrict_requests"];
  const allowed = available.filter((k) => {
    const key = KEY[k];
    return key !== undefined && held.includes(key);
  });
  const canEdit = !closed && held.includes("user.update");
  if (allowed.length === 0 && !canEdit) return null;

  return (
    <Card>
      <CardHeader title="Actions" description="Each needs a reason and is logged." />
      <CardBody className="flex flex-col gap-2">
        {allowed.map((k) => (
          <Button key={k} variant={k === "suspend" || k === "restrict_requests" ? "danger" : "outline"} onClick={() => setActive(k)} className="justify-start">
            {ACCOUNT_ACTION_LABELS[k]}
          </Button>
        ))}
        {canEdit && (
          <Button variant="outline" onClick={() => setEditing(true)} className="justify-start">
            Correct name or country
          </Button>
        )}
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
      {editing && <EditDialog account={account} onClose={() => setEditing(false)} />}
    </Card>
  );
}
