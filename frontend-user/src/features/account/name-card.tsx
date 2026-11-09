"use client";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Button, Card, CardBody, CardHeader, Field, Input, Notice, toast } from "@/components/ui";
import { nameSchema, type NameValues } from "@/schemas/auth.schema";
import { userService } from "@/services/user.service";
import { useAuthStore } from "@/stores/auth.store";
import { authErrorText, errorCode } from "@/features/auth/errors";
import { AL, AL_TEXT } from "@/constants/auth";
import { formatDate } from "@/lib/format";
import type { User } from "@/types/user";

/**
 * AL 4.5 First name / Last name. AL 4.1: same rules as Join, at most 5 changes per 30 days
 * (NAME_CHANGES_PER_30D), and the name passes the text check on save (AL 8.2). A refused name keeps
 * the previous one, with no penalty (AL 13).
 */
export function NameCard({ user }: { user: User }) {
  const patchUser = useAuthStore((s) => s.patchUser);
  const { register, handleSubmit, watch, reset, formState } = useForm<NameValues, unknown, { firstName: string; lastName: string }>({
    resolver: zodResolver(nameSchema),
    defaultValues: { firstName: user.firstName, lastName: user.lastName },
  });
  const save = useMutation({
    mutationFn: userService.updateName,
    onSuccess: (p, v) => {
      patchUser(p);
      reset(v);
      toast.success("Name saved");
    },
    onError: (err) => {
      if (errorCode(err) === "NAME_CHANGE_LIMIT") reset({ firstName: user.firstName, lastName: user.lastName });
    },
  });
  const blockedUntil = user.nameChangeAvailableAt && new Date(user.nameChangeAvailableAt).getTime() > Date.now() ? user.nameChangeAvailableAt : null;
  const e = formState.errors;
  const [firstName = "", lastName = ""] = watch(["firstName", "lastName"]);

  return (
    <Card>
      <CardHeader title="Name" description="Shown publicly as your first name and last initial, only inside things you post." />
      <CardBody>
        <form noValidate onSubmit={handleSubmit((v) => save.mutate(v))} className="space-y-4">
          {save.isError && <Notice tone="danger">{authErrorText(save.error)}</Notice>}
          {blockedUntil && !save.isError && <Notice tone="info">{AL_TEXT.nameLimit(formatDate(blockedUntil))}</Notice>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" htmlFor="n-first" required error={e.firstName?.message} count={{ value: firstName.length, max: AL.NAME_MAX }}>
              <Input id="n-first" autoComplete="given-name" maxLength={AL.NAME_MAX} disabled={!!blockedUntil} invalid={!!e.firstName} {...register("firstName")} />
            </Field>
            <Field label="Last name" htmlFor="n-last" required error={e.lastName?.message} count={{ value: lastName.length, max: AL.NAME_MAX }}>
              <Input id="n-last" autoComplete="family-name" maxLength={AL.NAME_MAX} disabled={!!blockedUntil} invalid={!!e.lastName} {...register("lastName")} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-caption">You can change your name up to {AL.NAME_CHANGES_PER_30D} times in 30 days.</p>
            <div className="flex gap-2">
              <Button variant="outline" disabled={!formState.isDirty || save.isPending} onClick={() => reset()}>
                Discard
              </Button>
              <Button type="submit" disabled={!formState.isDirty || !!blockedUntil} loading={save.isPending}>
                Save
              </Button>
            </div>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}
