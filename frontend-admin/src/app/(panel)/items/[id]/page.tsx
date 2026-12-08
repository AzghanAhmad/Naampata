"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { StateBadge } from "@/components/admin/state-badge";
import { KeyValues } from "@/components/admin/key-values";
import { Card, CardBody, CardHeader, Tabs } from "@/components/ui";
import { useItem } from "@/features/items/hooks/use-items";
import { ItemActions } from "@/features/items/components/item-actions";
import { ItemDaysActions } from "@/features/items/components/item-days-actions";
import { ItemDaysLedger, ItemNumbers, ItemSavedBy, ItemVersions } from "@/features/items/components/item-tabs";
import { ActionsTaken, ItemReviews } from "@/features/items/components/item-sections";
import { HistoryList } from "@/features/accounts/components/account-records";
import { FEATURE_LABELS } from "@/constants/geo";

type Tab = "fields" | "versions" | "days" | "numbers" | "saved" | "history" | "actions" | "reviews";

/** AP 4.8: one detail page reused for Offer, Event, Auction, Opportunity and Review. */
export default function ItemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>("fields");
  const query = useItem(id);
  return (
    <RequirePermission anyOf={["listing.read", "review.read"]}>
      <QueryBoundary query={query}>
        {(item) => (
          <>
            <PageHeader
              back={{ href: "/items", label: "Items" }}
              title={<span className="flex flex-wrap items-center gap-3">{item.title} <StateBadge state={item.visibility} /></span>}
              description={
                <>
                  {FEATURE_LABELS[item.type]} · {item.id}
                  {item.listingId && <> · <Link href={`/listings/${item.listingId}`} className="font-medium text-navy-700 hover:text-brand-700">{item.listingName ?? "Business"}</Link></>}
                  {item.accountId && <>{" · "}<Link href={`/accounts/${item.accountId}`} className="font-medium text-navy-700 hover:text-brand-700">{item.type === "review" ? "Author account" : "Owner account"}</Link></>}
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
                    ...(item.type !== "review"
                      ? [
                          { value: "versions" as const, label: "Versions", count: item.versions.length },
                          { value: "days" as const, label: "Days ledger" },
                          { value: "numbers" as const, label: "Numbers" },
                          { value: "saved" as const, label: "Saved by", count: item.savedByCount },
                        ]
                      : []),
                    { value: "history", label: "History" },
                    { value: "actions", label: "Actions taken", count: item.actionsTaken.length },
                    ...(item.reviews ? [{ value: "reviews" as const, label: "Reviews", count: item.reviews.length }] : []),
                  ]}
                />
                {tab === "fields" && (
                  <Card><CardHeader title="Every field" /><CardBody><KeyValues rows={[{ label: "State", value: item.state }, ...item.fields]} /></CardBody></Card>
                )}
                {tab === "versions" && <ItemVersions item={item} />}
                {tab === "days" && <ItemDaysLedger item={item} />}
                {tab === "numbers" && <ItemNumbers item={item} />}
                {tab === "saved" && <ItemSavedBy item={item} />}
                {tab === "history" && <Card><CardHeader title="History" description="From the audit log." /><HistoryList rows={item.history} /></Card>}
                {tab === "actions" && <ActionsTaken item={item} />}
                {tab === "reviews" && <ItemReviews item={item} />}
              </div>
              <div className="space-y-6"><ItemActions item={item} /><ItemDaysActions item={item} /></div>
            </div>
          </>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
