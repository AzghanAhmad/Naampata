"use client";

import Link from "next/link";
import { ChevronRight, LogOut } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, Card, CardHeader } from "@/components/ui";
import { DataCard } from "@/features/account/data-card";
import { useSignOut } from "@/features/account/use-sign-out";
import { maskEmail, maskPhone } from "@/features/auth/mask";
import { useAuthStore } from "@/stores/auth.store";
import { LEGAL_PAGES } from "@/constants/legal";
import { hasPassword } from "@/types/user";

/**
 * AL 4.5 Settings → Account, rows in the specified order. "About" opens the same pages as the website
 * footer (Credits & Attributions, Terms, Privacy Policy, the other legal pages, Contact Us).
 */
export default function SettingsPage() {
  const user = useAuthStore((s) => s.user);
  const signOut = useSignOut();
  if (!user) return null;

  const rows: { href: string; label: string; value?: React.ReactNode }[] = [
    { href: "/account/profile", label: "First name / Last name", value: `${user.firstName} ${user.lastName}` },
    { href: "/account/profile#email", label: "Email", value: maskEmail(user.email) },
    { href: "/account/profile", label: "Country", value: user.countryCode },
    {
      href: "/account/profile",
      label: "Phone",
      value: user.phone ? (
        <span className="flex items-center gap-2">
          {maskPhone(user.phone)} <Badge tone="neutral">not verified</Badge>
        </span>
      ) : (
        "Add"
      ),
    },
    { href: "/account/security", label: "Password", value: hasPassword(user) ? "Change" : "Set" },
    { href: "/account/security", label: "Sign-in methods" },
    { href: "/account/notifications", label: "Notifications" },
    { href: "/account/security#sessions", label: "Where you're signed in" },
    { href: "/account/history", label: "History" },
  ];
  const legal = LEGAL_PAGES.filter((p) => p.published && (p.slug === "terms" || p.slug === "privacy"));
  const otherLegal = LEGAL_PAGES.filter((p) => p.published && p.slug !== "terms" && p.slug !== "privacy");
  const about = [{ href: "/credits", label: "Credits & Attributions" }, ...[...legal, ...otherLegal].map((p) => ({ href: `/${p.slug}`, label: p.title })), { href: "/faqs", label: "FAQs & feedback" }, { href: "/contact", label: "Contact Us" }];

  return (
    <>
      <PageHeader title="Settings" />
      <div className="space-y-6">
        <Card>
          <CardHeader title="Account" />
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.label}>
                <Link href={r.href} className="flex items-center justify-between gap-4 px-5 py-4 text-sm hover:bg-canvas">
                  <span className="font-medium">{r.label}</span>
                  <span className="flex min-w-0 items-center gap-2 text-muted">
                    <span className="truncate">{r.value}</span>
                    <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
                  </span>
                </Link>
              </li>
            ))}
            <li>
              <button type="button" onClick={signOut} className="flex w-full items-center justify-between px-5 py-4 text-sm font-medium hover:bg-canvas">
                Sign out
                <LogOut className="h-4 w-4 text-muted" aria-hidden />
              </button>
            </li>
          </ul>
        </Card>
        <Card>
          <CardHeader title="About" />
          <ul className="grid gap-1 p-3 sm:grid-cols-2">
            {about.map((p) => (
              <li key={p.href}>
                <Link href={p.href} className="block rounded-lg px-3 py-2 text-sm text-muted hover:bg-canvas hover:text-ink">
                  {p.label}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <DataCard user={user} />
      </div>
    </>
  );
}
