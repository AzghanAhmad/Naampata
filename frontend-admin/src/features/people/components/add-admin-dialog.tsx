"use client";

import { useId } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Field, Input, Modal } from "@/components/ui";
import type { Role } from "@/types/role";
import { addAdminSchema, type AddAdminForm } from "../schemas/admin.schema";
import { useAddAdmin } from "../hooks/use-people";
import { RolePicker } from "./role-picker";

/** AP 3.5: name, work email, one or more roles → invitation link valid 24 hours. */
export function AddAdminDialog({ roles, onClose }: { roles: Role[]; onClose: () => void }) {
  const formId = useId();
  const { register, handleSubmit, control, formState } = useForm<AddAdminForm>({ resolver: zodResolver(addAdminSchema), defaultValues: { name: "", email: "", roleIds: [] } });
  const add = useAddAdmin(onClose);
  return (
    <Modal
      open
      onClose={onClose}
      title="Add admin person"
      description="They get an email link valid for 24 hours to set a password and 2FA."
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form={formId} variant="navy" loading={add.isPending}>Send invitation</Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit((v) => add.mutate(v))} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor="admin-name" required error={formState.errors.name?.message}>
            <Input id="admin-name" invalid={!!formState.errors.name} {...register("name")} />
          </Field>
          <Field label="Work email" htmlFor="admin-email" required error={formState.errors.email?.message}>
            <Input id="admin-email" type="email" invalid={!!formState.errors.email} {...register("email")} />
          </Field>
        </div>
        <Field label="Roles" required error={formState.errors.roleIds?.message}>
          <Controller control={control} name="roleIds" render={({ field }) => <RolePicker roles={roles} value={field.value} onChange={field.onChange} idPrefix="add" />} />
        </Field>
      </form>
    </Modal>
  );
}
