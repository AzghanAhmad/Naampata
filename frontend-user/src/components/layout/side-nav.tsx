"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

export interface SideNavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  exact?: boolean;
}

export interface SideNavSection {
  title?: string;
  items: SideNavItem[];
}

export function isActivePath(pathname: string, item: Pick<SideNavItem, "href" | "exact">) {
  return item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);
}

/** Vertical nav on desktop, horizontally scrolling pill bar on small screens. */
export function SideNav({ sections, tone = "light" }: { sections: SideNavSection[]; tone?: "light" | "navy" }) {
  const pathname = usePathname();
  const all = sections.flatMap((s) => s.items);
  const navy = tone === "navy";
  return (
    <>
      <nav aria-label="Section" className="-mx-4 overflow-x-auto px-4 pb-1 lg:hidden [scrollbar-width:none]">
        <ul className="flex gap-2">
          {all.map((item) => {
            const active = isActivePath(pathname, item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap",
                    active ? "border-navy-900 bg-navy-900 text-white" : "border-line bg-surface text-muted",
                  )}
                >
                  {item.label}
                  {!!item.badge && <span className="rounded-full bg-brand-500 px-1.5 text-xs text-white">{item.badge}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <nav aria-label="Section" className={cn("hidden rounded-2xl p-2 lg:block", navy ? "bg-navy-900" : "border border-line bg-surface shadow-card")}>
        {sections.map((section, si) => (
          <div key={si} className={cn(si > 0 && "mt-3 border-t pt-3", navy ? "border-white/10" : "border-line")}>
            {section.title && (
              <p className={cn("px-3 pb-1.5 text-xs font-semibold tracking-wide uppercase", navy ? "text-slate-400" : "text-muted")}>{section.title}</p>
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const active = isActivePath(pathname, item);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                        navy
                          ? active ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
                          : active ? "bg-brand-50 text-brand-700" : "text-muted hover:bg-navy-50 hover:text-ink",
                      )}
                    >
                      <span className={cn(active && !navy && "text-brand-600", active && navy && "text-brand-500")}>{item.icon}</span>
                      <span className="flex-1">{item.label}</span>
                      {!!item.badge && <span className="rounded-full bg-brand-500 px-1.5 text-xs font-semibold text-white">{item.badge}</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </>
  );
}
