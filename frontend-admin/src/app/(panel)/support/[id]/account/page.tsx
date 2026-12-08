"use client";

import { useParams } from "next/navigation";
import { Eye } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { StateBadge } from "@/components/admin/state-badge";
import { KeyValues } from "@/components/admin/key-values";
import { Card, CardBody, CardHeader, Notice } from "@/components/ui";
import { useTicketAccount } from "@/features/accounts/hooks/use-accounts";
import { HistoryList } from "@/features/accounts/components/account-records";
import { FEATURE_LABELS } from "@/constants/geo";
import { formatPhoneDisplay } from "@/lib/phone";

/**
 * AP 2.2 / AP 4.14: the reduced, read-only account view a Support Agent opens from a ticket.
 * Identity, plan, listing, item states and History as the person sees it — never admin names,
 * trust score, violations or chats. No actions.
 */
export default function TicketAccountPage() {
  const { id } = useParams<{ id: string }>();
  const query = useTicketAccount(id);
  return (
    <RequirePermission permission="OPEN_ACCOUNT_FROM_TICKET">
      <PageHeader back={{ href: `/support/${id}`, label: "Back to ticket" }} title="Account (from ticket)" />
      <Notice tone="warning" title="Read-only. This access is logged." className="mb-6">
        <span className="inline-flex items-center gap-1.5"><Eye className="h-4 w-4" aria-hidden /> You can look, but cannot change anything on this account.</span>
      </Notice>
      <QueryBoundary query={query}>
        {(a) => (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Identity and plan" />
              <CardBody>
                <KeyValues
                  rows={[
                    { label: "Display name", value: a.displayName },
                    { label: "Account ID", value: a.id },
                    { label: "Phone", value: formatPhoneDisplay(a.phone) },
                    { label: "Email", value: a.email },
                    { label: "State", value: <StateBadge state={a.state} /> },
                    { label: "Plan", value: a.plan },
                    { label: "Listing", value: a.listingName ? `${a.listingName} (${a.listingState})` : "None" },
                  ]}
                />
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Item states" />
              <ul className="divide-y divide-line">
                {a.itemStates.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                    <span>{FEATURE_LABELS[i.type]}: {i.title}</span>
                    <StateBadge state={i.state} />
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader title="History" description="Exactly as the account holder sees it." />
              <HistoryList rows={a.history} showAdminNames={false} />
            </Card>
          </div>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
