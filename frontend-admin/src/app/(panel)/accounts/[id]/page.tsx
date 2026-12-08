"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { StateBadge } from "@/components/admin/state-badge";
import { Notice, Tabs } from "@/components/ui";
import { useAccount } from "@/features/accounts/hooks/use-accounts";
import { AccountOverview } from "@/features/accounts/components/account-overview";
import { ChatsTab, HistoryTab, NotesTab, PurchasesTab, ViolationsTab } from "@/features/accounts/components/account-extras";
import { AccountActions } from "@/features/accounts/components/account-actions";

type Tab = "overview" | "violations" | "purchases" | "chats" | "notes" | "history";

export default function AccountDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>("overview");
  const query = useAccount(id);

  return (
    <RequirePermission permission="user.read">
      <QueryBoundary query={query}>
        {(account) => (
          <>
            <PageHeader
              back={{ href: "/accounts", label: "Accounts" }}
              title={<span className="flex flex-wrap items-center gap-3">{account.displayName} <StateBadge state={account.state} /></span>}
              description={account.id}
            />
            <Notice tone="info" className="mb-5">This open is logged as investigation access (Account opened, with your name, the time and your address). It does not appear in the person&rsquo;s own History.</Notice>
            <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
              <div className="min-w-0 space-y-6">
                <Tabs<Tab>
                  value={tab}
                  onChange={setTab}
                  items={[
                    { value: "overview", label: "Overview" },
                    ...(account.extras
                      ? [
                          { value: "violations" as const, label: "Violations and appeals", count: account.extras.violations.length + account.extras.appeals.length },
                          { value: "purchases" as const, label: "Purchase log" },
                          { value: "chats" as const, label: "Chats" },
                          { value: "notes" as const, label: "Notes" },
                          { value: "history" as const, label: "History" },
                        ]
                      : [{ value: "history" as const, label: "History" }]),
                  ]}
                />
                {tab === "overview" && <AccountOverview account={account} />}
                {tab === "violations" && account.extras && <ViolationsTab extras={account.extras} />}
                {tab === "purchases" && <PurchasesTab accountId={account.id} />}
                {tab === "chats" && <ChatsTab accountId={account.id} />}
                {tab === "notes" && <NotesTab accountId={account.id} />}
                {tab === "history" && <HistoryTab accountId={account.id} />}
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
