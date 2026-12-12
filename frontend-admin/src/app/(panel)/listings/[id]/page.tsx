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
import { useListing } from "@/features/listings/hooks/use-listings";
import { ListingAnalytics } from "@/features/listings/components/listing-analytics";
import { ListingCorrections } from "@/features/listings/components/listing-corrections";
import { ListingActions } from "@/features/listings/components/listing-actions";
import { HistoryList } from "@/features/accounts/components/account-records";
import { COUNTRY_NAME } from "@/constants/geo";
import { formatDate } from "@/lib/format";

type Tab = "overview" | "details" | "history" | "reports" | "analytics" | "actions";

export default function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>("overview");
  const query = useListing(id);

  return (
    <RequirePermission permission="business.read">
      <QueryBoundary query={query}>
        {(l) => (
          <>
            <PageHeader
              back={{ href: "/listings", label: "Listings" }}
              title={<span className="flex flex-wrap items-center gap-3">{l.name} <StateBadge state={l.state} /></span>}
              description={<>{l.id} · {l.category} · {l.city} · owner <Link href={`/accounts/${l.ownerAccountId}`} className="font-medium text-navy-700 hover:text-brand-700">{l.ownerName}</Link></>}
            />
            <Tabs<Tab>
              className="mb-6"
              value={tab}
              onChange={setTab}
              items={[
                { value: "overview", label: "Overview" },
                { value: "details", label: "Details" },
                { value: "history", label: "History" },
                { value: "reports", label: "Reports", count: l.reports.length },
                { value: "analytics", label: "Analytics" },
                { value: "actions", label: "Actions" },
              ]}
            />
            {tab === "overview" && (
              <Card>
                <CardBody>
                  <KeyValues
                    columns={3}
                    rows={[
                      { label: "State", value: <StateBadge state={l.state} /> },
                      { label: "Suspension reason", value: l.suspensionReason ?? "—" },
                      { label: "Rejection reason", value: l.rejectionReason ?? "—" },
                      { label: "Plan", value: l.plan },
                      { label: "Plan source", value: l.planSource ?? "—" },
                      { label: "City", value: `${l.city}, ${COUNTRY_NAME[l.countryCode] ?? l.countryCode}` },
                      { label: "Map pin", value: l.pin ? `${l.pin.lat.toFixed(5)}, ${l.pin.lng.toFixed(5)}` : "Not set" },
                      { label: "Created", value: formatDate(l.createdAt) },
                    ]}
                  />
                  {l.planWarning && <Notice tone="warning" className="mt-3">This Paid plan did not come from a store purchase. It must be reset before launch.</Notice>}
                </CardBody>
              </Card>
            )}
            {tab === "details" && (
              <Card>
                <CardHeader title="Every field" description="Read-only. Admins never edit live words or images (Rulebook 14.9)." />
                <CardBody><KeyValues rows={l.fields} /></CardBody>
              </Card>
            )}
            {tab === "history" && (
              <Card>
                <CardHeader title="History" description="Admin names shown; the owner sees “NAAMPATA team”." />
                <HistoryList rows={l.history} />
              </Card>
            )}
            {tab === "reports" && (
              <Card><CardHeader title="Reports" /><CardBody><ReportsTable reports={l.reports} /></CardBody></Card>
            )}
            {tab === "analytics" && <ListingAnalytics listingId={l.id} listingName={l.name} />}
            {tab === "actions" && (
              <div className="space-y-4">
                <Notice tone="info">There is no “edit listing” action. Only the moves below exist (AP 6.4); the corrections are for Super Admins.</Notice>
                <ListingActions listing={l} />
                <ListingCorrections listing={l} />
              </div>
            )}
          </>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
