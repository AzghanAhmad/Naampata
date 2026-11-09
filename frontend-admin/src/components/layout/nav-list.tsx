"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NAV } from "@/constants/nav";
import { usePermissions } from "@/hooks/use-permission";
import { useNavBadges } from "@/hooks/use-nav-badges";
import { cn } from "@/lib/cn";

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

/** Permission-aware navigation shared by the desktop sidebar and the mobile drawer. */
export function NavList({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const held = usePermissions();
  const badges = useNavBadges();

  const sections = NAV.map((s) => ({ ...s, items: s.items.filter((i) => i.anyOf.some((k) => held.includes(k))) })).filter((s) => s.items.length > 0);

  return (
    <nav aria-label="Main" className="space-y-5">
      {sections.map((section) => (
        <div key={section.label}>
          {!collapsed && <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-navy-100/50 uppercase">{section.label}</p>}
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const active = isActive(pathname, item.href);
              const count = item.badge ? badges[item.badge] : undefined;
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                      active ? "bg-white/10 text-white" : "text-navy-100/75 hover:bg-white/5 hover:text-white",
                      collapsed && "justify-center px-2",
                    )}
                  >
                    {active && <span className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-brand-500" aria-hidden />}
                    <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-brand-500" : "text-navy-100/60 group-hover:text-white")} aria-hidden />
                    {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                    {count !== undefined && count > 0 && (
                      <span
                        className={cn(
                          "rounded-full bg-brand-500 px-1.5 text-[11px] leading-5 font-semibold text-white tabular-nums",
                          collapsed && "absolute -top-0.5 -right-0.5 px-1 text-[10px] leading-4",
                        )}
                        aria-label={`${count} waiting`}
                      >
                        {count}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
