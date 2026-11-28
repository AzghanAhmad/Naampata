"use client";

import { LogOut } from "lucide-react";
import { Dropdown, type DropdownItem } from "@/components/ui";
import { useSessionStore } from "@/stores/session.store";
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
  const session = useSessionStore((s) => s.session);
  const signOut = useSignOut();
  if (!session) return null;

  const items: (DropdownItem | "separator")[] = [
    { label: <span className="text-caption">Roles: {session.roleNames.join(", ")}</span>, disabled: true },
    "separator",
    { label: "Sign out", icon: <LogOut className="h-4 w-4" />, onSelect: () => void signOut("manual"), danger: true },
  ];

  return (
    <Dropdown
      label="Account menu"
      items={items}
      trigger={
        <span className="flex items-center gap-2.5 rounded-xl px-1.5 py-1 hover:bg-navy-50">
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-navy-900 text-xs font-semibold text-white">{initials(session.name)}</span>
          <span className="hidden text-left leading-tight md:block">
            <span className="block text-sm font-medium text-ink">{session.name}</span>
            <span className="block text-xs text-muted">{session.roleNames[0]}</span>
          </span>
        </span>
      }
    />
  );
}
