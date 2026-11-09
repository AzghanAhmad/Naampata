"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Bookmark, Briefcase, LogOut, MessageSquare, Settings, User as UserIcon } from "lucide-react";
import { Dropdown, toast } from "@/components/ui";
import { authService } from "@/services/auth.service";
import { useAuthStore } from "@/stores/auth.store";
import { maskEmail } from "@/features/auth/mask";

export function UserAvatar({ name, size = 36 }: { name: string; size?: number }) {
  return (
    <span
      className="flex items-center justify-center rounded-full bg-navy-900 text-sm font-semibold text-white"
      style={{ width: size, height: size }}
      aria-hidden
    >
      {name.charAt(0).toUpperCase()}
    </span>
  );
}

export function UserMenu() {
  const { user, role, setUser } = useAuthStore();
  const router = useRouter();
  const qc = useQueryClient();
  if (!user) return null;

  async function signOut() {
    await authService.signOut();
    setUser(null);
    qc.clear();
    toast.info("Signed out");
    router.push("/");
    router.refresh();
  }

  return (
    <Dropdown
      label="Account menu"
      trigger={<UserAvatar name={user.firstName} />}
      items={[
        { label: <span className="font-medium">{user.displayName}<span className="block text-xs font-normal text-muted">{maskEmail(user.email)}</span></span> , href: "/account" },
        "separator",
        { label: "Profile", href: "/account/profile", icon: <UserIcon className="h-4 w-4" /> },
        { label: "Messages", href: "/account/messages", icon: <MessageSquare className="h-4 w-4" /> },
        { label: "Saved", href: "/account/saved", icon: <Bookmark className="h-4 w-4" /> },
        role === "BUSINESS_OWNER"
          ? { label: "Business dashboard", href: "/account/business", icon: <Briefcase className="h-4 w-4" /> }
          : { label: "List your business", href: "/account/business/new", icon: <Briefcase className="h-4 w-4" /> },
        { label: "Settings", href: "/account/settings", icon: <Settings className="h-4 w-4" /> },
        "separator",
        { label: "Sign out", onSelect: signOut, icon: <LogOut className="h-4 w-4" />, danger: true },
      ]}
    />
  );
}
