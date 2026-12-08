"use client";

import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { useCreateRole, useRoles } from "@/features/people/hooks/use-people";
import { RoleForm } from "@/features/roles/components/role-form";

export default function NewRolePage() {
  const router = useRouter();
  const roles = useRoles();
  const create = useCreateRole(() => router.push("/roles"));
  return (
    <RequirePermission permission="roles.manage">
      <PageHeader back={{ href: "/roles", label: "Roles" }} title="New custom role" description="Tick permissions from the master list. Saving is logged." />
      <QueryBoundary query={roles}>
        {(list) => <RoleForm takenNames={list.map((r) => r.name)} pending={create.isPending} onSubmit={(v, reason) => create.mutate({ ...v, reason })} />}
      </QueryBoundary>
    </RequirePermission>
  );
}
