"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { StateBadge } from "@/components/admin/state-badge";
import { Card, CardHeader, Notice, Tabs } from "@/components/ui";
import { useAccount } from "@/features/accounts/hooks/use-accounts";
import { AccountOverview } from "@/features/accounts/components/account-overview";
import { HistoryList, PurchaseLog, SafetyRecords } from "@/features/accounts/components/account-records";
import { AccountChats } from "@/features/accounts/components/account-chats";
import { AccountNotes } from "@/features/accounts/components/account-notes";
import { AccountActions } from "@/features/accounts/components/account-actions";

type Tab = "overview" | "safety" | "purchases" | "chats" | "notes" | "history";

export default function AccountDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>("overview");
  const query = useAccount(id);

  return (
    <RequirePermission permission="INVESTIGATE">
      <QueryBoundary query={query}>
        {(account) => (
          <>
            <PageHeader
              back={{ href: "/accounts", label: "Accounts" }}
              title={<span className="flex flex-wrap items-center gap-3">{account.displayName} <StateBadge state={account.state} /></span>}
              description={
                <>
                  {account.id} · {account.plan}
                  {account.listingId && (
                    <> · <Link href={`/listings/${account.listingId}`} className="font-medium text-navy-700 hover:text-brand-700">{account.listingName}</Link></>
                  )}
                </>
              }
            />
            <Notice tone="info" className="mb-5">This open was logged as investigation access. It does not appear in the person&rsquo;s History.</Notice>
            <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
              <div className="min-w-0 space-y-6">
                <Tabs<Tab>
                  value={tab}
                  onChange={setTab}
                  items={[
                    { value: "overview", label: "Overview" },
                    { value: "safety", label: "Violations & appeals", count: account.violations.length },
                    { value: "purchases", label: "Purchase log" },
                    { value: "chats", label: "Chats" },
                    { value: "notes", label: "Admin notes", count: account.notes.length },
                    { value: "history", label: "History" },
                  ]}
                />
                {tab === "overview" && <AccountOverview account={account} />}
                {tab === "safety" && <SafetyRecords account={account} />}
                {tab === "purchases" && <PurchaseLog account={account} />}
                {tab === "chats" && <AccountChats account={account} />}
                {tab === "notes" && <AccountNotes account={account} />}
                {tab === "history" && (
                  <Card>
                    <CardHeader title="History" description="The rows the person sees, with the admin's name in place of “NAAMPATA team”." />
                    <HistoryList rows={account.history} />
                  </Card>
                )}
              </div>
              <div className="space-y-4">
                <AccountActions account={account} />
              </div>
            </div>
          </>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
