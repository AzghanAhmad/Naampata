"use client";

import { Bell, Bookmark, Briefcase, ClipboardList, Gift, History, Star, Heart, LayoutGrid, MessageSquare, Settings, Shield, User } from "lucide-react";
import { SideNav, type SideNavSection } from "@/components/layout/side-nav";
import { useAuthStore } from "@/stores/auth.store";

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  const role = useAuthStore((s) => s.role);
  const sections: SideNavSection[] = [
    {
      items: [
        { href: "/account", label: "Overview", icon: <LayoutGrid className="h-4 w-4" />, exact: true },
        { href: "/account/messages", label: "Messages", icon: <MessageSquare className="h-4 w-4" /> },
        { href: "/account/requests", label: "My requests", icon: <ClipboardList className="h-4 w-4" /> },
        { href: "/account/reviews", label: "My reviews", icon: <Star className="h-4 w-4" /> },
        { href: "/account/saved", label: "Saved", icon: <Bookmark className="h-4 w-4" /> },
        { href: "/account/following", label: "Following", icon: <Heart className="h-4 w-4" /> },
      ],
    },
    {
      title: "Account",
      items: [
        { href: "/account/profile", label: "Profile", icon: <User className="h-4 w-4" /> },
        { href: "/account/security", label: "Security", icon: <Shield className="h-4 w-4" /> },
        { href: "/account/notifications", label: "Notifications", icon: <Bell className="h-4 w-4" /> },
        { href: "/account/history", label: "History", icon: <History className="h-4 w-4" /> },
        { href: "/account/settings", label: "Settings", icon: <Settings className="h-4 w-4" /> },
        { href: "/account/affiliate", label: "Earn with NAAMPATA", icon: <Gift className="h-4 w-4" /> },
      ],
    },
    {
      title: "Business",
      items: [
        role === "BUSINESS_OWNER"
          ? { href: "/account/business", label: "Business dashboard", icon: <Briefcase className="h-4 w-4" /> }
          : { href: "/account/business/new", label: "List My Business", icon: <Briefcase className="h-4 w-4" /> },
      ],
    },
  ];

  return (
    <div className="container-page grid gap-6 py-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:py-8">
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <SideNav sections={sections} />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
