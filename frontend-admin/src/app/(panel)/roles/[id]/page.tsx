"use client";

import { useParams, useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Card, CardBody, CardHeader, Notice } from "@/components/ui";
import { useRole, useRoles, useUpdateRole } from "@/features/people/hooks/use-people";
import { RoleForm } from "@/features/roles/components/role-form";
import { PermissionChecklist } from "@/features/roles/components/permission-checklist";
import { PERMISSION_BY_KEY } from "@/constants/permissions";

export default function RoleDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const role = useRole(id);
  const roles = useRoles();
  const update = useUpdateRole(() => router.push("/roles"));

  return (
    <RequirePermission permission="MANAGE_ROLES">
      <QueryBoundary query={role}>
        {(r) =>
          r.builtIn ? (
            <>
              <PageHeader back={{ href: "/roles", label: "Roles" }} title={r.name} description={r.description} />
              <Notice tone="info" className="mb-5">Built-in · Not editable (AP 4.12).</Notice>
              <Card>
                <CardHeader title={`Keys on this keyring (${r.permissions.length})`} />
                <CardBody>
                  {r.permissions.some((k) => PERMISSION_BY_KEY[k].neverInCustomRole) && (
                    <p className="mb-3 text-caption">Includes system keys not offered to custom roles: {r.permissions.filter((k) => PERMISSION_BY_KEY[k].neverInCustomRole).join(", ")}.</p>
                  )}
                  <PermissionChecklist value={r.permissions} disabled />
                </CardBody>
              </Card>
            </>
          ) : (
            <>
              <PageHeader back={{ href: "/roles", label: "Roles" }} title={`Edit ${r.name}`} description={r.state === "retired" ? "This role is retired." : undefined} />
              <RoleForm
                role={r}
                takenNames={(roles.data ?? []).filter((x) => x.id !== r.id).map((x) => x.name)}
                pending={update.isPending}
                onSubmit={(v) => update.mutate({ id: r.id, input: v })}
              />
            </>
          )
        }
      </QueryBoundary>
    </RequirePermission>
  );
}
