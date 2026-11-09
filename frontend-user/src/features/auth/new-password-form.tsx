"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Field, Notice } from "@/components/ui";
import { PasswordInput, StrengthMeter } from "./password-input";
import { authErrorText, fieldForError } from "./errors";
import { newPasswordSchema, type NewPasswordValues } from "@/schemas/auth.schema";
import { AL } from "@/constants/auth";

/**
 * New password + Confirm (AL 4.4, AL 3.8.1, AL 3.9 Undo page). Follows the AL 4.1 password rules and
 * messages; the compromised-password check answers from the API.
 */
export function NewPasswordForm({
  email,
  submitLabel = "Save",
  onSubmit,
  className,
}: {
  email?: string;
  submitLabel?: string;
  onSubmit: (password: string) => Promise<unknown>;
  className?: string;
}) {
  const [general, setGeneral] = useState<string>();
  const { register, handleSubmit, watch, setError, formState } = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema(email)),
    defaultValues: { password: "", confirm: "" },
  });
  const [password = "", confirm = ""] = watch(["password", "confirm"]);
  const e = formState.errors;

  async function submit(v: NewPasswordValues) {
    setGeneral(undefined);
    try {
      await onSubmit(v.password);
    } catch (err) {
      if (fieldForError(err) === "password") setError("password", { message: authErrorText(err) });
      else setGeneral(authErrorText(err));
    }
  }

  return (
    <form noValidate onSubmit={handleSubmit(submit)} className={className}>
      <div className="space-y-4">
        {general && <Notice tone="danger">{general}</Notice>}
        <Field label="New password" htmlFor="np-pw" required error={e.password?.message} count={{ value: password.length, max: AL.PASSWORD_MAX }}>
          <PasswordInput id="np-pw" autoComplete="new-password" maxLength={AL.PASSWORD_MAX} invalid={!!e.password} {...register("password")} />
        </Field>
        <StrengthMeter password={password} />
        <Field label="Confirm" htmlFor="np-confirm" required error={e.confirm?.message} count={{ value: confirm.length, max: AL.PASSWORD_MAX }}>
          <PasswordInput id="np-confirm" autoComplete="new-password" maxLength={AL.PASSWORD_MAX} invalid={!!e.confirm} {...register("confirm")} />
        </Field>
        <Button type="submit" size="lg" className="w-full" loading={formState.isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
