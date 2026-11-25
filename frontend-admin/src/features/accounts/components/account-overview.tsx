import Link from "next/link";
import { Can } from "@/components/auth/can";
import { Apple, Globe, Mail, Monitor } from "lucide-react";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui";
import { KeyValues } from "@/components/admin/key-values";
import { StateBadge } from "@/components/admin/state-badge";
import { COUNTRY_NAME } from "@/constants/geo";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import type { AccountDetail } from "@/types/account";

const RUNGS = ["No violations", "Warning", "7-day restriction", "30-day suspension", "Permanent removal"];

export function AccountOverview({ account }: { account: AccountDetail }) {
  const t = account.totals;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Identity" />
        <CardBody>
          <KeyValues
            rows={[
              { label: "Display name", value: account.displayName },
              { label: "Account ID", value: <span className="font-mono">{account.id}</span> },
              { label: "Phone", value: account.phone },
              { label: "Email", value: `${account.email} (${account.emailVerified ? "verified" : "unverified"})` },
              { label: "City", value: `${account.city}, ${COUNTRY_NAME[account.countryCode] ?? account.countryCode}` },
              { label: "Joined", value: `${formatDate(account.createdAt)} on the ${account.joinPlatform.toLowerCase()}` },
              { label: "18+ confirmed", value: formatDate(account.adultConfirmedAt) },
              { label: "Plan", value: account.plan },
              { label: "State", value: <StateBadge state={account.state} /> },
              { label: "Listing", value: account.listingName ? `${account.listingName} (${account.listingState})` : "None" },
              { label: "Suspension reason", value: account.suspensionReason ?? "—" },
              {
                label: "Affiliate",
                value: account.affiliate ? (
                  <Can permission="VIEW_AFFILIATES" fallback="Yes">
                    <Link href={`/affiliates/${account.affiliate.id}`} className="font-medium text-navy-700 hover:text-brand-700">{account.affiliate.code} ({account.affiliate.state})</Link>
                  </Can>
                ) : "No",
              },
              { label: "Referred by affiliate code", value: account.referredByCode ?? "None" },
            ]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Trust and ladder position" description="Violations count over a rolling 12 months (Rulebook 3.11.1)." />
        <CardBody className="space-y-4">
          <div className="flex items-end gap-6">
            <div>
              <p className="text-caption">Trust score</p>
              <p className="text-3xl font-semibold tabular-nums">{account.trustScore}</p>
            </div>
            <div>
              <p className="text-caption">Ladder position</p>
              <p className="text-sm font-medium">{RUNGS[account.ladderRung] ?? `Rung ${account.ladderRung}`}</p>
            </div>
          </div>
          <ol className="grid grid-cols-4 gap-1.5" aria-label="Penalty ladder">
            {RUNGS.slice(1).map((r, i) => (
              <li key={r} className={`rounded-lg px-2 py-1.5 text-center text-[11px] font-medium ${i < account.ladderRung ? "bg-red-50 text-red-700 ring-1 ring-red-200" : "bg-canvas text-muted"}`}>
                {r}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            {account.requestsRestricted && <Badge tone="warning">Requests restricted</Badge>}
            {account.purchaseBlocked && <Badge tone="danger">Purchase block</Badge>}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Sign-in and marketing" description="Read-only (AL 11.1)." />
        <CardBody className="space-y-4">
          <KeyValues
            rows={[
              { label: "Marketing email", value: <span className="inline-flex items-center gap-1.5"><Mail className="h-4 w-4 text-muted" aria-hidden />{account.marketingEmail.optedIn ? "Yes" : "No"} · since {formatDate(account.marketingEmail.changedAt)}</span> },
              {
                label: "Connected sign-in",
                value: (
                  <span className="flex flex-wrap gap-1.5">
                    <Badge tone={account.linkedProviders.google ? "info" : "neutral"}><Globe className="h-3 w-3" aria-hidden /> Google {account.linkedProviders.google ? "linked" : "not linked"}</Badge>
                    <Badge tone={account.linkedProviders.apple ? "info" : "neutral"}><Apple className="h-3 w-3" aria-hidden /> Apple {account.linkedProviders.apple ? "linked" : "not linked"}</Badge>
                  </span>
                ),
              },
            ]}
          />
          <div>
            <p className="mb-2 text-label">Active sessions</p>
            {account.sessions.length === 0 ? (
              <p className="text-meta">No active sessions.</p>
            ) : (
              <ul className="divide-y divide-line rounded-xl border border-line text-sm">
                {account.sessions.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                    <span className="flex items-center gap-2"><Monitor className="h-4 w-4 text-muted" aria-hidden />{s.device} · {s.platform}</span>
                    <span className="text-caption">{s.city} · {formatDateTime(s.lastActiveAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Analytics totals" description="Sum across every listing the account has held; each listing counts once (AP 12.7)." />
        <CardBody>
          <KeyValues
            columns={3}
            rows={[
              { label: "Views", value: formatNumber(t.views) },
              { label: "Saves", value: formatNumber(t.saves) },
              { label: "Shares", value: formatNumber(t.shares) },
              { label: "Contacts", value: formatNumber(t.contacts) },
              { label: "Followers", value: formatNumber(t.followers) },
              { label: "Requests received", value: formatNumber(t.requestsReceived) },
            ]}
          />
        </CardBody>
      </Card>
    </div>
  );
}
