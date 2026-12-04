"use client";

import Link from "next/link";
import { BarChart3, ClipboardList, CreditCard, ExternalLink, FileText, History, LayoutGrid, MessageSquare, Megaphone, Settings, Star, Users, CalendarDays, Gavel } from "lucide-react";
import { Badge, Skeleton } from "@/components/ui";
import { SideNav, type SideNavSection } from "@/components/layout/side-nav";
import { useLeadUnread, useMyListing } from "../hooks/use-business";
import { LISTING_STATE, publicListingHref } from "../lib/listing-helpers";

const icon = "h-4 w-4";
const sections: SideNavSection[] = [
  {
    items: [
      { href: "/account/business/dashboard", label: "Overview", icon: <LayoutGrid className={icon} /> },
      { href: "/account/business/listing", label: "Listing", icon: <FileText className={icon} /> },
      { href: "/account/business/offers", label: "Offers", icon: <Megaphone className={icon} /> },
      { href: "/account/business/events", label: "Events", icon: <CalendarDays className={icon} /> },
      { href: "/account/business/items", label: "Auctions & more", icon: <Gavel className={icon} /> },
      { href: "/account/business/requests", label: "Requests", icon: <ClipboardList className={icon} /> },
      { href: "/account/business/reviews", label: "Reviews", icon: <Star className={icon} /> },
      { href: "/account/business/inbox", label: "Inbox", icon: <MessageSquare className={icon} /> },
      { href: "/account/business/analytics", label: "Analytics", icon: <BarChart3 className={icon} /> },
      { href: "/account/business/followers", label: "Followers", icon: <Users className={icon} /> },
    ],
  },
  {
    title: "Manage",
    items: [
      { href: "/account/business/plan", label: "Plan", icon: <CreditCard className={icon} /> },
      { href: "/account/business/settings", label: "Settings", icon: <Settings className={icon} /> },
      { href: "/account/business/history", label: "History", icon: <History className={icon} /> },
    ],
  },
];

function HeaderStrip() {
  const { data: l, isPending, isError } = useMyListing();
  return (
    <div className="bg-navy-900 text-white">
      <div className="container-page flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-brand-500 uppercase">Business</p>
          {isPending ? (
            <Skeleton className="mt-1 h-6 w-48 bg-white/10" />
          ) : isError || !l ? (
            <p className="text-lg font-semibold">Your listing</p>
          ) : (
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <h2 className="truncate text-lg font-semibold">{l.name}</h2>
              <Badge tone={LISTING_STATE[l.state].tone} dot>{LISTING_STATE[l.state].label}</Badge>
              <Badge tone={l.plan === "PAID" ? "brand" : "neutral"}>{l.plan === "PAID" ? "Paid plan" : "Free plan"}</Badge>
            </div>
          )}
        </div>
        {l && l.state === "LIVE" && (
          <Link href={publicListingHref(l)} className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 px-3 py-1.5 text-sm font-medium hover:bg-white/10">
            View public page <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </Link>
        )}
      </div>
    </div>
  );
}

export function BusinessShell({ children }: { children: React.ReactNode }) {
  const unread = useLeadUnread().data ?? 0;
  // The Requests entry carries the count of leads not yet opened.
  const withBadge: SideNavSection[] = sections.map((s) => ({ ...s, items: s.items.map((i) => (i.href === "/account/business/requests" && unread > 0 ? { ...i, badge: unread } : i)) }));
  return (
    <>
      <HeaderStrip />
      <div className="container-page grid gap-6 py-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:py-8">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <SideNav sections={withBadge} tone="navy" />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}
