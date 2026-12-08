"use client";

import { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { DataTable, Dropdown, type Column, type DropdownItem } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { ADMIN_PEOPLE_REASONS, joinReason } from "@/constants/reasons";
import { StateBadge } from "@/components/admin/state-badge";
import { formatDateTime } from "@/lib/format";
import { useSessionStore } from "@/stores/session.store";
import type { AdminPerson } from "@/types/admin";
import type { Role } from "@/types/role";
import type { AdminPersonAction } from "@/services/admin.service";
import { useAdminAction, useChangeRoles } from "../hooks/use-people";
import { RolePicker } from "./role-picker";

const ACTION_COPY: Record<AdminPersonAction, { title: string; body: string; label: string; danger?: boolean }> = {
  suspend: { title: "Suspend", body: "All their sessions end at once. A Super Admin can make them Active again.", label: "Suspend", danger: true },
  unsuspend: { title: "Make active", body: "They can sign in again. A locked account is released too.", label: "Make active" },
  remove: { title: "Remove", body: "They can never sign in again. The account stays in the audit log forever.", label: "Remove", danger: true },
  force_password_reset: { title: "Force password reset", body: "They must set a new password at next sign-in.", label: "Force reset" },
  reset_2fa: { title: "Reset 2FA", body: "Do this only after a voice check. They set up 2FA again at next sign-in.", label: "Reset 2FA", danger: true },
  reinvite: { title: "Re-invite", body: "Sends a new 24-hour invitation link; the old link stops working.", label: "Re-invite" },
};

/** The API refuses suspending or removing yourself (403), so those two are not offered on your own row. */
function actionsFor(p: AdminPerson, isSelf: boolean): AdminPersonAction[] {
  const own: AdminPersonAction[] = isSelf ? [] : ["suspend", "remove"];
  switch (p.state) {
    case "active":
      return [...own, "force_password_reset"];
    case "locked":
      // A locked account is released with "Make active".
      return ["unsuspend", ...(isSelf ? [] : ["remove" as const]), "force_password_reset"];
    case "suspended":
      return isSelf ? ["unsuspend"] : ["unsuspend", "remove"];
    case "invited":
      return isSelf ? ["reinvite"] : ["reinvite", "remove"];
    case "removed":
      return [];
  }
}

export function PeopleTable({ people, roles, loading, error, onRetry }: { people: AdminPerson[] | undefined; roles: Role[]; loading: boolean; error: boolean; onRetry: () => void }) {
  const [pending, setPending] = useState<{ person: AdminPerson; action: AdminPersonAction } | null>(null);
  const [rolesFor, setRolesFor] = useState<AdminPerson | null>(null);
  const [roleIds, setRoleIds] = useState<string[]>([]);
  const act = useAdminAction(() => setPending(null));
  const change = useChangeRoles(() => setRolesFor(null));
  const selfId = useSessionStore((s) => s.session?.adminId);

  const columns: Column<AdminPerson>[] = [
    { key: "name", header: "Name", primary: true, cell: (p) => (<div><p className="font-medium">{p.name}</p><p className="text-caption">{p.email}</p></div>), sortValue: (p) => p.name },
    { key: "roles", header: "Roles", cell: (p) => <span className="text-sm">{p.roles.map((r) => r.name).join(", ")}</span> },
    { key: "state", header: "State", cell: (p) => <StateBadge state={p.state} /> },
    { key: "login", header: "Last login", cell: (p) => formatDateTime(p.lastLoginAt), sortValue: (p) => p.lastLoginAt ?? "", hideable: true },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        rows={people}
        rowKey={(p) => p.id}
        loading={loading}
        error={error}
        onRetry={onRetry}
        caption="Admin people"
        empty={{ title: "No admin people" }}
        rowActions={(p) => {
          const acts = actionsFor(p, p.id === selfId);
          if (p.state === "removed") return null;
          const items: DropdownItem[] = [
            { label: "Change roles", onSelect: () => { setRoleIds(p.roleIds); setRolesFor(p); } },
            ...acts.map((a) => ({ label: ACTION_COPY[a].title, danger: ACTION_COPY[a].danger, onSelect: () => setPending({ person: p, action: a }) })),
          ];
          return <Dropdown label={`Actions for ${p.name}`} items={items} trigger={<span className="inline-flex h-8 w-8 items-center justify-center rounded-lg hover:bg-navy-50"><MoreHorizontal className="h-4 w-4" /></span>} />;
        }}
      />
      {pending && (
        <ReasonDialog
          open
          onClose={() => setPending(null)}
          reasons={ADMIN_PEOPLE_REASONS[pending.action === "reinvite" ? "reinvite" : pending.action]}
          onConfirm={(v) => act.mutate({ id: pending.person.id, action: pending.action, reason: joinReason(v.reason, v.note) })}
          pending={act.isPending}
          tone={ACTION_COPY[pending.action].danger ? "danger" : "default"}
          title={`${ACTION_COPY[pending.action].title}: ${pending.person.name}?`}
          description={ACTION_COPY[pending.action].body}
          confirmLabel={ACTION_COPY[pending.action].label}
        />
      )}
      {rolesFor && (
        <ReasonDialog
          open
          onClose={() => setRolesFor(null)}
          title={`Change roles: ${rolesFor.name}`}
          description="All of their sessions end at once (AP 8.2)."
          reasons={ADMIN_PEOPLE_REASONS.change_roles}
          confirmLabel="Save roles"
          tone="danger"
          pending={change.isPending}
          confirmDisabled={roleIds.length === 0}
          onConfirm={(v) => change.mutate({ id: rolesFor.id, roleIds, reason: joinReason(v.reason, v.note) })}
        >
          <RolePicker roles={roles} value={roleIds} onChange={setRoleIds} idPrefix="change" />
          {roleIds.length === 0 && <p className="mt-2 text-xs font-medium text-danger">Choose at least one role.</p>}
        </ReasonDialog>
      )}
    </>
  );
}
