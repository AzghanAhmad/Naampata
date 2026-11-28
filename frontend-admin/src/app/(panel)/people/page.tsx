"use client";

import { useState } from "react";
import { UserPlus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Button, Tabs } from "@/components/ui";
import { useAdmins, useRoles } from "@/features/people/hooks/use-people";
import { PeopleTable } from "@/features/people/components/people-table";
import { AddAdminDialog } from "@/features/people/components/add-admin-dialog";
import { PanelUsage } from "@/features/people/components/panel-usage";
import { ADMIN_SUPER_MAX, SUPER_ADMIN_ROLE_KEY } from "@/constants/roles";

type Tab = "people" | "usage";

export default function AdminPeoplePage() {
  const admins = useAdmins();
  const roles = useRoles();
  const [adding, setAdding] = useState(false);
  const [tab, setTab] = useState<Tab>("people");
  const activeSupers = admins.data?.filter((a) => a.state === "active" && a.roles.some((r) => r.key === SUPER_ADMIN_ROLE_KEY)).length;
  return (
    // TODO(spec): AP 12.4 makes panel usage "Super Admin only" but AP 6.2 has no row for it; it rides on the admin-people key, which only Super Admin holds by default.
    <RequirePermission permission="admin.manage">
      <PageHeader
        title="Admin People"
        description={`Everyone who can sign in to this panel. At most ${ADMIN_SUPER_MAX} active Super Admins${activeSupers !== undefined ? ` (now ${activeSupers})` : ""}. You cannot suspend or remove yourself.`}
        actions={tab === "people" ? <Button variant="primary" onClick={() => setAdding(true)} disabled={!roles.data}><UserPlus className="h-4 w-4" aria-hidden /> Add admin</Button> : undefined}
      />
      <Tabs<Tab> className="mb-5" value={tab} onChange={setTab} items={[{ value: "people", label: "People" }, { value: "usage", label: "Panel usage" }]} />
      {tab === "people" && (
        <PeopleTable people={admins.data} roles={roles.data ?? []} loading={admins.isPending || roles.isPending} error={admins.isError || roles.isError} onRetry={() => { admins.refetch(); roles.refetch(); }} />
      )}
      {tab === "usage" && <PanelUsage />}
      {adding && roles.data && <AddAdminDialog roles={roles.data} onClose={() => setAdding(false)} />}
    </RequirePermission>
  );
}
