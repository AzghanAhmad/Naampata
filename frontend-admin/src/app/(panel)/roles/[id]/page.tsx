"use client";

import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Card, CardBody, CardHeader, Notice } from "@/components/ui";
import { useRole, useRoles, useUpdateRole } from "@/features/people/hooks/use-people";
import { RoleForm } from "@/features/roles/components/role-form";
import { PermissionChecklist } from "@/features/roles/components/permission-checklist";
import { isNeverInCustomRole } from "@/constants/permissions";
import { usePermission } from "@/hooks/use-permission";

export default function RoleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const role = useRole(id);
  const roles = useRoles();
  const update = useUpdateRole(() => router.push("/roles"));
  const canManage = usePermission("roles.manage");

  return (
    <RequirePermission permission="roles.read">
      <QueryBoundary query={role}>
        {(r) =>
          r.builtIn || !canManage ? (
            <>
              <PageHeader back={{ href: "/roles", label: "Roles" }} title={r.name} description={r.description} />
              <Notice tone="info" className="mb-5">{r.builtIn ? "Built-in · Not editable (AP 4.12)." : "You can look at this role but not change it."}</Notice>
              <Card>
                <CardHeader title={`Keys on this keyring (${r.permissions.length})`} />
                <CardBody>
                  {r.permissions.some(isNeverInCustomRole) && (
                    <p className="mb-3 text-caption">Includes system keys not offered to custom roles: {r.permissions.filter(isNeverInCustomRole).join(", ")}.</p>
                  )}
                  <PermissionChecklist value={r.permissions} disabled />
                </CardBody>
              </Card>
            </>
          ) : (
            <>
              <PageHeader back={{ href: "/roles", label: "Roles" }} title={`Edit ${r.name}`} />
              <RoleForm
                role={r}
                takenNames={(roles.data ?? []).filter((x) => x.id !== r.id).map((x) => x.name)}
                pending={update.isPending}
                onSubmit={(v, reason) => update.mutate({ id: r.id, input: v, current: r, reason })}
              />
            </>
          )
        }
      </QueryBoundary>
    </RequirePermission>
  );
}
