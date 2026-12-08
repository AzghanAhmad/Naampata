"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useUiStore } from "@/stores/ui.store";
import { cn } from "@/lib/cn";
import { BrandMark } from "./brand-mark";
import { NavList } from "./nav-list";
import { SUPPORT, telHref } from "@/constants/site";
import { formatPhoneDisplay } from "@/lib/phone";

export function Sidebar() {
  const collapsed = useUiStore((s) => s.sidebarCollapsed);
  const toggle = useUiStore((s) => s.toggleSidebar);
  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col bg-navy-900 transition-[width] duration-200 lg:flex",
        collapsed ? "w-[72px]" : "w-64",
      )}
    >
      <div className={cn("flex h-16 items-center border-b border-white/10", collapsed ? "justify-center px-2" : "px-5")}>
        <BrandMark compact={collapsed} />
      </div>
      <div className="flex-1 overflow-y-auto px-3 py-5 [scrollbar-width:thin]">
        <NavList collapsed={collapsed} />
      </div>
      {!collapsed && (
        <div className="space-y-0.5 border-t border-white/10 px-5 py-3 text-xs text-navy-100/70">
          <p className="font-medium text-navy-100">Contact</p>
          <a href={`mailto:${SUPPORT.email}`} className="block hover:text-white">{SUPPORT.email}</a>
          <a href={telHref(SUPPORT.phone)} className="block hover:text-white">{formatPhoneDisplay(SUPPORT.phone)}</a>
          <p>{SUPPORT.address}</p>
        </div>
      )}
      <button
        type="button"
        onClick={toggle}
        className="flex h-12 items-center justify-center gap-2 border-t border-white/10 text-sm text-navy-100/70 hover:bg-white/5 hover:text-white"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        {!collapsed && "Collapse"}
      </button>
    </aside>
  );
}
