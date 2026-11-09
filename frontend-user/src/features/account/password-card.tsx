"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Button, ButtonLink, Card, CardBody, CardHeader, Field, Notice, toast } from "@/components/ui";
import { PasswordInput, StrengthMeter } from "@/features/auth/password-input";
import { authErrorText, fieldForError } from "@/features/auth/errors";
import { changePasswordSchema, type ChangePasswordValues } from "@/schemas/auth.schema";
import { userService } from "@/services/user.service";
import { AL } from "@/constants/auth";
import { hasPassword, type User } from "@/types/user";

/**
 * AL 3.8 / AL 4.5 Password (set / change). Change: current password, then the new one; a wrong
 * current password answers "Wrong password."; every other session ends and one security notification
 * is sent. An account with no password sets one through Forgot password (AL 3.7).
 */
export function PasswordCard({ user }: { user: User }) {
  if (!hasPassword(user)) {
    return (
      <Card>
        <CardHeader title="Password" description="Your account signs in with Google or Apple and has no password." />
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-meta">Set one with a code sent to your email. Both ways will then work.</p>
          <ButtonLink href="/forgot-password?returnTo=/account/security" variant="outline">
            Set a password
          </ButtonLink>
        </CardBody>
      </Card>
    );
  }
  return <ChangePasswordForm user={user} />;
}

function ChangePasswordForm({ user }: { user: User }) {
  const qc = useQueryClient();
  const { register, handleSubmit, watch, reset, setError, formState } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema(user.email)),
    defaultValues: { current: "", next: "" },
  });
  const change = useMutation({
    mutationFn: (v: ChangePasswordValues) => userService.changePassword(v.current, v.next),
    onSuccess: () => {
      reset();
      void qc.invalidateQueries({ queryKey: ["sessions"] });
      toast.success("Password changed", "Other devices were signed out.");
    },
    onError: (err) => {
      if (fieldForError(err) === "password") setError("next", { message: authErrorText(err) });
    },
  });
  const e = formState.errors;
  const [current = "", next = ""] = watch(["current", "next"]);

  return (
    <Card>
      <CardHeader title="Password" description={`${AL.PASSWORD_MIN}–${AL.PASSWORD_MAX} characters. Changing it signs out your other devices.`} />
      <CardBody>
        <form noValidate onSubmit={handleSubmit((v) => change.mutate(v))} className="max-w-md space-y-4">
          {change.isError && fieldForError(change.error) !== "password" && <Notice tone="danger">{authErrorText(change.error)}</Notice>}
          <Field label="Current password" htmlFor="pw-cur" error={e.current?.message} count={{ value: current.length, max: AL.PASSWORD_MAX }}>
            <PasswordInput id="pw-cur" autoComplete="current-password" maxLength={AL.PASSWORD_MAX} invalid={!!e.current} {...register("current")} />
          </Field>
          <Field label="New password" htmlFor="pw-new" error={e.next?.message} count={{ value: next.length, max: AL.PASSWORD_MAX }}>
            <PasswordInput id="pw-new" autoComplete="new-password" maxLength={AL.PASSWORD_MAX} invalid={!!e.next} {...register("next")} />
          </Field>
          <StrengthMeter password={next} />
          <Button type="submit" loading={change.isPending}>
            Change password
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
