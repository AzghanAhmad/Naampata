"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Can } from "@/components/auth/can";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { Badge, Button, ButtonLink, Card } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { joinReason, ROLE_REASONS } from "@/constants/reasons";
import { useRetireRole, useRoles } from "@/features/people/hooks/use-people";
import { ADMIN_ROLES_MAX } from "@/constants/roles";
import type { Role } from "@/types/role";

export default function RolesPage() {
  const router = useRouter();
  const query = useRoles();
  const [retiring, setRetiring] = useState<Role | null>(null);
  const retire = useRetireRole(() => setRetiring(null));
  const customCount = query.data?.filter((r) => !r.builtIn).length ?? 0;
  const atMax = customCount >= ADMIN_ROLES_MAX;

  return (
    <RequirePermission permission="roles.read">
      <PageHeader
        title="Roles"
        description={`Permissions are keys; roles are keyrings. Custom roles: ${customCount} of ${ADMIN_ROLES_MAX}.`}
        actions={
          <Can permission="roles.manage">
            {atMax ? (
              <Button disabled title={`At most ${ADMIN_ROLES_MAX} custom roles`}><Plus className="h-4 w-4" aria-hidden /> New custom role</Button>
            ) : (
              <ButtonLink href="/roles/new" variant="primary"><Plus className="h-4 w-4" aria-hidden /> New custom role</ButtonLink>
            )}
          </Can>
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
                            {r.builtIn && <Badge tone="navy"><Lock className="h-3 w-3" aria-hidden /> Built-in · Not editable</Badge>}
                          </p>
                          <p className="text-caption">{r.description}</p>
                          <p className="mt-0.5 text-xs text-muted">{r.permissionCount} permissions · {r.holderCount} holder(s)</p>
                        </div>
                        <div className="flex gap-2">
                          <Can permission="roles.manage" fallback={<Button size="sm" variant="outline" onClick={() => router.push(`/roles/${r.id}`)}>View</Button>}>
                            <Button size="sm" variant="outline" onClick={() => router.push(`/roles/${r.id}`)}>{r.builtIn ? "View" : "Edit"}</Button>
                            {!r.builtIn && <Button size="sm" variant="ghost" className="text-danger" onClick={() => setRetiring(r)}>Retire</Button>}
                          </Can>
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
      <ReasonDialog
        open={Boolean(retiring)}
        onClose={() => setRetiring(null)}
        onConfirm={(v) => retiring && retire.mutate({ id: retiring.id, reason: joinReason(v.reason, v.note) })}
        pending={retire.isPending}
        reasons={ROLE_REASONS.retire}
        tone="danger"
        title={`Retire ${retiring?.name ?? ""}?`}
        description="Retiring is refused while any admin holds this role; you will see who holds it. A retired role cannot be brought back."
        confirmLabel="Retire role"
      />
    </RequirePermission>
  );
}
