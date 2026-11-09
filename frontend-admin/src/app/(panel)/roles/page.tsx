"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { StateBadge } from "@/components/admin/state-badge";
import { Badge, Button, ButtonLink, Card, ConfirmDialog } from "@/components/ui";
import { useRoles, useSetRoleState } from "@/features/people/hooks/use-people";
import { ADMIN_ROLES_MAX } from "@/constants/roles";
import type { Role } from "@/types/role";

export default function RolesPage() {
  const router = useRouter();
  const query = useRoles();
  const [retiring, setRetiring] = useState<Role | null>(null);
  const setState = useSetRoleState(() => setRetiring(null));
  const customCount = query.data?.filter((r) => !r.builtIn).length ?? 0;
  const atMax = customCount >= ADMIN_ROLES_MAX;

  return (
    <RequirePermission permission="MANAGE_ROLES">
      <PageHeader
        title="Roles"
        description={`Permissions are keys; roles are keyrings. Custom roles: ${customCount} of ${ADMIN_ROLES_MAX}.`}
        actions={
          atMax ? (
            <Button disabled title={`At most ${ADMIN_ROLES_MAX} custom roles`}><Plus className="h-4 w-4" aria-hidden /> New custom role</Button>
          ) : (
            <ButtonLink href="/roles/new" variant="primary"><Plus className="h-4 w-4" aria-hidden /> New custom role</ButtonLink>
          )
        }
      />
      <QueryBoundary query={query}>
        {(roles) => (
          <div className="space-y-6">
            {[true, false].map((builtIn) => (
              <section key={String(builtIn)}>
                <h2 className="mb-3 text-section-title">{builtIn ? "Built-in roles" : "Custom roles"}</h2>
                <Card>
                  <ul className="divide-y divide-line">
                    {roles.filter((r) => r.builtIn === builtIn).map((r) => (
                      <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                            <Link href={`/roles/${r.id}`} className="hover:text-brand-700">{r.name}</Link>
                            {r.builtIn ? <Badge tone="navy"><Lock className="h-3 w-3" aria-hidden /> Built-in · Not editable</Badge> : <StateBadge state={r.state} />}
                          </p>
                          <p className="text-caption">{r.description}</p>
                          <p className="mt-0.5 text-xs text-muted">{r.permissions.length} permissions · {r.holderIds.length} holder(s)</p>
                        </div>
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" onClick={() => router.push(`/roles/${r.id}`)}>{r.builtIn ? "View" : "Edit"}</Button>
                          {!r.builtIn && (r.state === "active" ? (
                            <Button size="sm" variant="ghost" className="text-danger" onClick={() => setRetiring(r)}>Retire</Button>
                          ) : (
                            <Button size="sm" variant="ghost" onClick={() => setState.mutate({ id: r.id, state: "active" })}>Reactivate</Button>
                          ))}
                        </div>
                      </li>
                    ))}
                    {!builtIn && roles.every((r) => r.builtIn) && <li className="px-5 py-6 text-center text-meta">No custom roles yet.</li>}
                  </ul>
                </Card>
              </section>
            ))}
          </div>
        )}
      </QueryBoundary>
      <ConfirmDialog
        open={Boolean(retiring)}
        onClose={() => setRetiring(null)}
        onConfirm={() => retiring && setState.mutate({ id: retiring.id, state: "retired" })}
        loading={setState.isPending}
        tone="danger"
        title={`Retire ${retiring?.name ?? ""}?`}
        description="Retiring is refused while any admin holds this role; you will see who holds it."
        confirmLabel="Retire role"
      />
    </RequirePermission>
  );
}
