"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Download, Mail, Trash2 } from "lucide-react";
import { ApiError } from "@/lib/api-client";
import { Button, Card, CardHeader, ConfirmDialog, Field, Notice, toast } from "@/components/ui";
import { PasswordInput } from "@/features/auth/password-input";
import { PROVIDER_LABEL } from "@/features/auth/provider-buttons";
import { authErrorText, errorCode } from "@/features/auth/errors";
import { userService, type Reauth } from "@/services/user.service";
import { authService } from "@/services/auth.service";
import { AL } from "@/constants/auth";
import { formatDate } from "@/lib/format";
import { hasPassword, type Provider, type User } from "@/types/user";

/**
 * AL 4.5 / Rulebook 11.8.4: "Download my data" sits directly beside "Delete account".
 * Export: one per 7 days; the link arrives by email and opens a signed-in page (Rulebook 11.8.2, 11.8.5).
 * Delete: follows Deletion Logic and Rulebook 11.2 — the account is hidden and signed out at once, with
 * a 30-day recovery window that only a fresh sign-in can use (AL 3.11).
 */
export function DataCard({ user }: { user: User }) {
  const qc = useQueryClient();
  const withPassword = hasPassword(user);
  const providers = user.signInMethods.filter((m): m is Provider => m === "GOOGLE" || m === "APPLE");
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState("");

  const exportData = useMutation({
    mutationFn: userService.requestDataExport,
    onSuccess: () => toast.success("Check your email", "We sent you a link to download your data. It works for 24 hours."),
  });
  const saveData = useMutation({
    mutationFn: userService.downloadDataExport,
    onSuccess: () => toast.success("Download started", "Your data was saved as naampata-my-data.json."),
  });
  const cooldownUntil = errorCode(exportData.error) === "EXPORT_COOLDOWN" && exportData.error instanceof ApiError ? exportData.error.message : null;

  const deleteAccount = useMutation({
    mutationFn: (reauth: Reauth) => userService.requestAccountDeletion(reauth),
    onSuccess: async ({ deletion }) => {
      await authService.signOut();
      qc.clear();
      toast.success("Account scheduled for deletion", deletion.recoverUntil ? `Sign in before ${formatDate(deletion.recoverUntil)} to keep it.` : undefined);
      window.location.assign("/");
    },
  });

  return (
    <Card>
      <CardHeader title="Your data" />
      <div className="grid gap-px overflow-hidden rounded-b-2xl bg-line sm:grid-cols-2">
        <div className="flex flex-col gap-3 bg-surface p-5">
          <div>
            <p className="text-sm font-medium">Download my data</p>
            <p className="text-caption">
              Everything on your account as one file. Save it to this device now, or have us email you a download link (one emailed link every {AL.DATA_EXPORT_COOLDOWN_DAYS} days).
            </p>
          </div>
          {/* TODO(spec): Rulebook 11.8.5 sets the 7-day limit but not the message shown when it applies. */}
          {cooldownUntil && <Notice tone="info">You can request another export on {formatDate(cooldownUntil)}.</Notice>}
          {exportData.isError && !cooldownUntil && <Notice tone="danger">{authErrorText(exportData.error)}</Notice>}
          {saveData.isError && <Notice tone="danger">{authErrorText(saveData.error)}</Notice>}
          <div className="mt-auto flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => saveData.mutate()} loading={saveData.isPending}>
              <Download className="h-4 w-4" aria-hidden /> Download to this device
            </Button>
            <Button variant="outline" onClick={() => exportData.mutate()} loading={exportData.isPending}>
              <Mail className="h-4 w-4" aria-hidden /> Email me a link
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-3 bg-surface p-5">
          <div>
            <p className="text-sm font-medium text-danger">Delete account</p>
            <p className="text-caption">
              You&apos;re signed out and your account is hidden at once. You have {AL.DELETION_RECOVERY_DAYS} days to change your mind by signing in again.
              {user.listingId && " Your business listing is hidden too."}
              {/* BL 4A.8 */} Your reviews stay if you delete your account. Your name is removed from them.
              {" "}A store subscription is not cancelled by deleting your account; cancel it in the store.
            </p>
          </div>
          <Button variant="danger" className="mt-auto w-fit" onClick={() => setDeleting(true)}>
            <Trash2 className="h-4 w-4" aria-hidden /> Delete account
          </Button>
        </div>
      </div>
      {/* TODO(spec): the exact confirmation steps and wording belong to the Deletion Logic
          specification (not supplied); password, or a fresh Google/Apple sign-in, is used here. */}
      <ConfirmDialog
        open={deleting}
        onClose={() => {
          setDeleting(false);
          setPassword("");
          deleteAccount.reset();
        }}
        onConfirm={() => withPassword && deleteAccount.mutate({ password })}
        loading={deleteAccount.isPending}
        confirmDisabled={!withPassword || !password}
        tone="danger"
        title="Delete your account?"
        description={`You'll be signed out on every device. Signing in again within ${AL.DELETION_RECOVERY_DAYS} days recovers the account.`}
        confirmLabel="Delete account"
      >
        <div className="space-y-3">
          {deleteAccount.isError && <Notice tone="danger">{authErrorText(deleteAccount.error)}</Notice>}
          {withPassword ? (
            <Field label="Enter your password to confirm" htmlFor="del-pw" count={{ value: password.length, max: AL.PASSWORD_MAX }}>
              <PasswordInput id="del-pw" autoComplete="current-password" maxLength={AL.PASSWORD_MAX} value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
          ) : (
            providers.map((p) => (
              <Button key={p} variant="outline" className="w-full" loading={deleteAccount.isPending} onClick={() => deleteAccount.mutate({ provider: p })}>
                Confirm with {PROVIDER_LABEL[p]}
              </Button>
            ))
          )}
        </div>
      </ConfirmDialog>
    </Card>
  );
}
