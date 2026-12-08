"use client";

import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Card, CardBody, CardHeader, Field, Input, Notice, Textarea } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { joinReason, ROLE_EDIT_REASONS, ROLE_REASONS } from "@/constants/reasons";
import { ROLE_NAME_MAX } from "@/constants/roles";
import type { Role } from "@/types/role";
import { roleSchema, type RoleForm as RoleFormValues } from "../schemas/role.schema";
import { PermissionChecklist } from "./permission-checklist";

export function RoleForm({
  role,
  takenNames,
  pending,
  onSubmit,
}: {
  role?: Role;
  takenNames: string[];
  pending: boolean;
  onSubmit: (values: RoleFormValues, reason: string) => void;
}) {
  const [reasonFor, setReasonFor] = useState<RoleFormValues | null>(null);
  const { register, handleSubmit, control, watch, formState } = useForm<RoleFormValues>({
    resolver: zodResolver(roleSchema(takenNames)),
    defaultValues: { name: role?.name ?? "", description: role?.description ?? "", permissions: role?.permissions ?? [] },
  });
  const name = watch("name");
  const editing = Boolean(role);

  return (
    <form onSubmit={handleSubmit((v) => setReasonFor(v))} className="space-y-6" noValidate>
      {editing && (
        <Notice tone="warning" title="This change affects every admin currently holding this role. Their sessions will end.">
          {role && role.holderCount > 0 ? `${role.holderCount} admin(s) hold it now.` : "Nobody holds it right now."}
        </Notice>
      )}
      <Card>
        <CardHeader title="Role" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="role-name" required count={{ value: name.length, max: ROLE_NAME_MAX }} error={formState.errors.name?.message}>
            <Input id="role-name" maxLength={ROLE_NAME_MAX} invalid={!!formState.errors.name} {...register("name")} />
          </Field>
          <Field label="Description" htmlFor="role-desc" error={formState.errors.description?.message}>
            <Textarea id="role-desc" rows={2} maxLength={300} {...register("description")} />
          </Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Permissions" description="A role can only bundle actions that already exist (Rulebook 14.1). “View CSAM content” is never offered." />
        <CardBody>
          <Controller control={control} name="permissions" render={({ field }) => <PermissionChecklist value={field.value} onChange={field.onChange} />} />
          {formState.errors.permissions && <p role="alert" className="mt-3 text-xs font-medium text-danger">{formState.errors.permissions.message}</p>}
        </CardBody>
      </Card>
      <div className="flex justify-end">
        <Button type="submit" variant="navy" size="lg" loading={pending && !editing} disabled={pending && editing}>{editing ? "Save role" : "Create role"}</Button>
      </div>
      <ReasonDialog
        open={Boolean(reasonFor)}
        onClose={() => setReasonFor(null)}
        onConfirm={(r) => reasonFor && onSubmit(reasonFor, joinReason(r.reason, r.note))}
        pending={pending}
        tone={editing ? "danger" : "default"}
        title={editing ? "Save changes to this role?" : "Create this role?"}
        description={editing ? "This change affects every admin currently holding this role. Their sessions will end." : "The new role is logged."}
        reasons={editing ? ROLE_EDIT_REASONS : ROLE_REASONS.create}
        confirmLabel={editing ? "Save and end sessions" : "Create role"}
      />
    </form>
  );
}
