"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { Logo } from "./logo";
import { UserMenu } from "./user-menu";
import { NotificationsBell } from "./notifications-bell";
import { SearchBox } from "@/components/search/search-box";
import { PlaceSelector } from "@/components/search/place-selector";
import { ButtonLink, Drawer, Skeleton } from "@/components/ui";
import { useAuthStore } from "@/stores/auth.store";
import { AccountStateBanner } from "@/components/account/account-state-banner";

const NAV = [
  { href: "/offers", label: "Offers" },
  { href: "/events", label: "Events" },
  { href: "/auctions", label: "Auctions" },
  { href: "/opportunities", label: "Opportunities" },
  { href: "/business", label: "For businesses" },
];

/** One header everywhere: logo, search, place selector, sign in (PRD-02). */
export function SiteHeader() {
  const pathname = usePathname();
  const { status, role } = useAuthStore();
  const [menu, setMenu] = useState(false);
  // On Home the hero search is the largest element, so the header doesn't repeat it.
  const showSearch = pathname !== "/";

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85">
      <div className="container-page flex h-16 items-center gap-3 lg:gap-6">
        <Logo className="shrink-0" />
        {showSearch && (
          <div className="hidden flex-1 items-center gap-2 md:flex md:max-w-2xl">
            <SearchBox key={pathname} className="flex-1" />
            <PlaceSelector className="max-w-44" />
          </div>
        )}
        <nav aria-label="Main" className="ml-auto hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="rounded-lg px-3 py-2 text-sm font-medium text-muted hover:bg-navy-50 hover:text-ink">
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          {status === "loading" ? (
            <Skeleton className="h-9 w-9 rounded-full" />
          ) : status === "authenticated" ? (
            <>
              {role === "BUSINESS_OWNER" && (
                <ButtonLink href="/account/business" variant="secondary" size="sm" className="hidden sm:inline-flex">
                  Dashboard
                </ButtonLink>
              )}
              <NotificationsBell />
              <UserMenu />
            </>
          ) : (
            <>
              <ButtonLink href="/login" variant="ghost" size="sm" className="hidden sm:inline-flex">
                Sign in
              </ButtonLink>
              <ButtonLink href="/register" size="sm">
                Join
              </ButtonLink>
            </>
          )}
          <button type="button" className="rounded-lg p-2 text-ink hover:bg-navy-50 lg:hidden" onClick={() => setMenu(true)} aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>
      {showSearch && (
        <div className="container-page flex gap-2 pb-3 md:hidden">
          <SearchBox key={pathname} className="flex-1" />
          <PlaceSelector compact className="max-w-28" />
        </div>
      )}
      <AccountStateBanner />
      <Drawer open={menu} onClose={() => setMenu(false)} title="Menu">
        <nav aria-label="Mobile" className="flex flex-col gap-1" onClick={() => setMenu(false)}>
          {[{ href: "/", label: "Home" }, ...NAV, { href: "/how-it-works", label: "How it works" }, { href: "/about", label: "About" }, { href: "/contact", label: "Contact us" }].map((n) => (
            <Link key={n.href} href={n.href} className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-navy-50">
              {n.label}
            </Link>
          ))}
          {status !== "authenticated" && (
            <Link href="/login" className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-navy-50">Sign in</Link>
          )}
        </nav>
      </Drawer>
    </header>
  );
}
