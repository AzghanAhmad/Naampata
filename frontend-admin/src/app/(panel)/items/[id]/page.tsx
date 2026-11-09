"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { StateBadge } from "@/components/admin/state-badge";
import { KeyValues } from "@/components/admin/key-values";
import { ReportsTable } from "@/components/admin/reports-table";
import { Card, CardBody, CardHeader, Notice, Tabs } from "@/components/ui";
import { Can } from "@/components/auth/can";
import { PeopleList } from "@/features/listings/components/people-list";
import { useItem } from "@/features/items/hooks/use-items";
import { ItemActions } from "@/features/items/components/item-actions";
import { ActionsTaken, DaysLedger, ItemNumbers, ItemReviews, ItemVersions } from "@/features/items/components/item-sections";
import { HistoryList } from "@/features/accounts/components/account-records";
import { FEATURE_LABELS } from "@/constants/geo";

type Tab = "fields" | "versions" | "history" | "days" | "reports" | "numbers" | "saved" | "reviews";

/** AP 4.8: one detail page reused for Offer, Event, Auction, Request, Opportunity and Review. */
export default function ItemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>("fields");
  const query = useItem(id);
  return (
    <RequirePermission permission="INVESTIGATE">
      <QueryBoundary query={query}>
        {(item) => (
          <>
            <PageHeader
              back={{ href: "/items", label: "Items" }}
              title={<span className="flex flex-wrap items-center gap-3">{item.title} <StateBadge state={item.visibility} /></span>}
              description={
                <>
                  {FEATURE_LABELS[item.type]} · {item.id}
                  {item.listingId && <> · <Link href={`/listings/${item.listingId}`} className="font-medium text-navy-700 hover:text-brand-700">{item.listingName}</Link></>}
                  {" · "}<Link href={`/accounts/${item.accountId}`} className="font-medium text-navy-700 hover:text-brand-700">Owner account</Link>
                </>
              }
            />
            <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
              <div className="min-w-0 space-y-6">
                <Tabs<Tab>
                  value={tab}
                  onChange={setTab}
                  items={[
                    { value: "fields", label: "Fields" },
                    { value: "versions", label: "Versions", count: item.versions.length },
                    { value: "history", label: "History" },
                    { value: "days", label: "Days ledger" },
                    { value: "reports", label: "Reports", count: item.reports.length },
                    { value: "numbers", label: "Numbers" },
                    { value: "saved", label: "Saved by", count: item.savedByCount },
                    ...(item.reviews ? [{ value: "reviews" as const, label: "Reviews", count: item.reviews.length }] : []),
                  ]}
                />
                {tab === "fields" && (
                  <Card><CardHeader title="Every field" /><CardBody><KeyValues rows={[{ label: "State", value: item.state }, { label: "Days left", value: String(item.daysLeft) }, ...item.fields]} /></CardBody></Card>
                )}
                {tab === "versions" && <ItemVersions item={item} />}
                {tab === "history" && <Card><CardHeader title="History" description="Admin names shown." /><HistoryList rows={item.history} /></Card>}
                {tab === "days" && <DaysLedger item={item} />}
                {tab === "reports" && (
                  <div className="space-y-4">
                    <Card><CardHeader title="Reports" /><CardBody><ReportsTable reports={item.reports} /></CardBody></Card>
                    <ActionsTaken item={item} />
                  </div>
                )}
                {tab === "numbers" && <ItemNumbers item={item} />}
                {tab === "saved" && (
                  <Can permission="OPEN_FOLLOWER_LISTS" fallback={<Notice tone="info">The Saved by list needs the follower-list permission.</Notice>}>
                    <PeopleList source={{ type: "item", id: item.id }} kind="saved" count={item.savedByCount} />
                  </Can>
                )}
                {tab === "reviews" && <ItemReviews item={item} />}
              </div>
              <div><ItemActions item={item} /></div>
            </div>
          </>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
