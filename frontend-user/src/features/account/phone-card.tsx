"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, Field, Input, Notice, toast } from "@/components/ui";
import { phoneSchema } from "@/schemas/auth.schema";
import { userService } from "@/services/user.service";
import { useAuthStore } from "@/stores/auth.store";
import { authErrorText } from "@/features/auth/errors";
import { maskPhone } from "@/features/auth/mask";
import type { User } from "@/types/user";

const PHONE_MAX = 16;

/**
 * AL 3.10 / AL 4.5 Phone (optional): add, change or remove; marked "not verified". Stored only — not a
 * login, never shown publicly, never an identity (AL 6.4). Listing phones are separate (BL 4.7.7).
 */
export function PhoneCard({ user }: { user: User }) {
  const patchUser = useAuthStore((s) => s.patchUser);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [phone, setPhone] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const save = useMutation({
    mutationFn: userService.setPhone,
    onSuccess: (p, value) => {
      patchUser({ phone: p.phone });
      setEditing(false);
      setRemoving(false);
      toast.success(value ? "Phone saved" : "Phone removed");
    },
  });

  function submit() {
    const parsed = phoneSchema.safeParse({ phone });
    if (!parsed.success) return setFieldError(parsed.error.issues[0].message);
    setFieldError(undefined);
    save.mutate(parsed.data.phone);
  }

  return (
    <Card>
      <CardHeader title="Phone" description="Optional. Not used to sign in and never shown publicly." />
      <CardBody className="space-y-4">
        {save.isError && <Notice tone="danger">{authErrorText(save.error)}</Notice>}
        {editing ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <Field label="Phone number" htmlFor="ph-number" className="flex-1" error={fieldError} count={{ value: phone.length, max: PHONE_MAX }}>
              <Input id="ph-number" type="tel" autoComplete="tel" maxLength={PHONE_MAX} placeholder="+15125550123" invalid={!!fieldError} value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
            <div className="flex gap-2 sm:mt-7">
              <Button variant="outline" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button loading={save.isPending} onClick={submit}>
                Save
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-sm">
              {user.phone ? (
                <>
                  {maskPhone(user.phone)} <Badge tone="neutral">not verified</Badge>
                </>
              ) : (
                <span className="text-muted">No phone added</span>
              )}
            </p>
            <div className="flex gap-2">
              {user.phone && (
                <Button variant="ghost" size="sm" onClick={() => setRemoving(true)}>
                  Remove
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setPhone(user.phone ?? "");
                  setEditing(true);
                }}
              >
                {user.phone ? "Change" : "Add"}
              </Button>
            </div>
          </div>
        )}
      </CardBody>
      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        onConfirm={() => save.mutate(null)}
        loading={save.isPending}
        title="Remove your phone number?"
        confirmLabel="Remove"
        tone="danger"
      />
    </Card>
  );
}
