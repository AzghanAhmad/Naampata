"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, LogOut } from "lucide-react";
import { Dropdown, type DropdownItem, toast } from "@/components/ui";
import { useSessionStore } from "@/stores/session.store";
import { BUILT_IN_ROLES } from "@/constants/roles";
import { firstAllowedHref } from "@/constants/nav";
import { useMocks } from "@/config/env";
import { useSignOut } from "@/features/auth/hooks/use-sign-out";

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function UserMenu() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const session = useSessionStore((s) => s.session);
  const preview = useSessionStore((s) => s.preview);
  const setPreview = useSessionStore((s) => s.setPreview);
  const signOut = useSignOut();
  if (!session) return null;

  function previewAs(roleId: string | null) {
    const role = BUILT_IN_ROLES.find((r) => r.id === roleId);
    setPreview(role ? { roleId: role.id, roleName: role.name, permissions: [...role.permissions] } : null);
    queryClient.invalidateQueries();
    toast.info(role ? `Previewing as ${role.name}` : "Back to your own roles");
    router.push(firstAllowedHref(role ? [...role.permissions] : session!.permissions));
  }

  const items: (DropdownItem | "separator")[] = [
    { label: <span className="text-caption">Roles: {session.roleNames.join(", ")}</span>, disabled: true },
  ];
  // Dev-only: lets reviewers see each built-in role's navigation without separate logins.
  if (useMocks) {
    items.push("separator", { label: <span className="text-xs font-semibold tracking-wide text-brand-700 uppercase">Dev: preview as role</span>, disabled: true });
    for (const role of BUILT_IN_ROLES) {
      items.push({ label: `${preview?.roleId === role.id ? "● " : ""}${role.name}`, icon: <Eye className="h-4 w-4 text-muted" />, onSelect: () => previewAs(role.id) });
    }
    if (preview) items.push({ label: "Stop preview", onSelect: () => previewAs(null) });
  }
  items.push("separator", { label: "Sign out", icon: <LogOut className="h-4 w-4" />, onSelect: () => void signOut("manual"), danger: true });

  return (
    <Dropdown
      label="Account menu"
      items={items}
      trigger={
        <span className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 hover:bg-navy-50">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">{initials(session.name)}</span>
          <span className="hidden text-left leading-tight md:block">
            <span className="block text-sm font-medium text-ink">{session.name}</span>
            <span className="block text-xs text-muted">{preview ? `Preview: ${preview.roleName}` : session.roleNames[0]}</span>
          </span>
        </span>
      }
    />
  );
}
