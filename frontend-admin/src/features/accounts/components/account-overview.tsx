import Link from "next/link";
import { Mail, Monitor } from "lucide-react";
import { Can } from "@/components/auth/can";
import { Badge, Card, CardBody, CardHeader, EmptyState, ErrorState, Skeleton } from "@/components/ui";
import { KeyValues } from "@/components/admin/key-values";
import { StateBadge } from "@/components/admin/state-badge";
import { COUNTRY_NAME } from "@/constants/geo";
import { errorMessage } from "@/lib/api-client";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import type { AccountDetail } from "@/types/account";
import { useAccountActivity } from "../hooks/use-accounts";
import { formatPhoneDisplay } from "@/lib/phone";
import { ExtrasCards } from "./account-extras";

function Sessions({ accountId }: { accountId: string }) {
  const activity = useAccountActivity(accountId);
  if (activity.isPending) return <Skeleton className="h-16 w-full rounded-xl" />;
  if (activity.isError) return <ErrorState className="py-6" description={errorMessage(activity.error)} onRetry={() => activity.refetch()} />;
  const sessions = activity.data.sessions;
  if (sessions.length === 0) return <p className="text-meta">No sessions recorded.</p>;
  return (
    <ul className="divide-y divide-line rounded-xl border border-line text-sm">
      {sessions.map((s) => {
        const live = s.revokedAt === null && new Date(s.expiresAt).getTime() > Date.now();
        return (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <span className="flex min-w-0 items-center gap-2"><Monitor className="h-4 w-4 shrink-0 text-muted" aria-hidden /><span className="truncate">{s.device}</span></span>
            <span className="flex items-center gap-2 text-caption">
              {s.ipAddress ?? "—"} · {formatDateTime(s.lastUsedAt ?? s.createdAt)}
              <Badge tone={live ? "success" : "neutral"}>{live ? "Active" : s.revokedAt ? "Ended" : "Expired"}</Badge>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function AccountOverview({ account }: { account: AccountDetail }) {
  const c = account.counts;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Identity" />
        <CardBody>
          <KeyValues
            rows={[
              { label: "Display name", value: account.displayName },
              { label: "Full name", value: [account.firstName, account.lastName].filter(Boolean).join(" ") || "—" },
              { label: "Account ID", value: <span className="font-mono">{account.id}</span> },
              { label: "Phone", value: account.phone ? formatPhoneDisplay(account.phone) : "—" },
              { label: "Email", value: `${account.email} (${account.emailVerified ? "verified" : "unverified"})` },
              { label: "Country", value: account.countryCode ? (COUNTRY_NAME[account.countryCode] ?? account.countryCode) : "—" },
              { label: "Joined", value: formatDate(account.createdAt) },
              { label: "Last sign-in", value: formatDateTime(account.lastLoginAt) },
              { label: "State", value: <StateBadge state={account.state} /> },
              { label: "Roles in the app", value: account.roles.map((r) => r.name).join(", ") || "—" },
              { label: "Deletion requested", value: account.deletionRequestedAt ? formatDateTime(account.deletionRequestedAt) : "No" },
            ]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Business" description="The business this account owns, if any." />
        <CardBody>
          {account.business ? (
            <KeyValues
              rows={[
                { label: "Name", value: <Can permission="business.read" fallback={account.business.name}><Link href={`/listings?business=${account.business.id}`} className="font-medium text-navy-700 hover:text-brand-700">{account.business.name}</Link></Can> },
                { label: "Code", value: <span className="font-mono">{account.business.code}</span> },
                { label: "Status", value: <StateBadge state={account.business.status.toLowerCase()} /> },
                { label: "Plan", value: account.business.plan },
                { label: "Created", value: formatDate(account.business.createdAt) },
              ]}
            />
          ) : (
            <EmptyState className="py-6" title="No business" />
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Activity counts" description="What the account has done on NAAMPATA." />
        <CardBody>
          <KeyValues
            columns={3}
            rows={[
              { label: "Reviews written", value: formatNumber(c.reviews) },
              { label: "Reports filed", value: formatNumber(c.reportsFiled) },
              { label: "Reports against", value: formatNumber(c.reportsAgainst) },
              { label: "Appeals", value: formatNumber(c.appeals) },
              { label: "Active sessions", value: formatNumber(c.activeSessions) },
            ]}
          />
        </CardBody>
      </Card>

      {account.extras && <ExtrasCards account={account} extras={account.extras} />}

      <Card>
        <CardHeader title="Sign-in and marketing" description="Read-only." />
        <CardBody className="space-y-4">
          <KeyValues
            rows={[{ label: "Marketing email", value: <span className="inline-flex items-center gap-1.5"><Mail className="h-4 w-4 text-muted" aria-hidden />{account.marketingOptIn ? "Opted in" : "Not opted in"}</span> }]}
          />
          <div>
            <p className="mb-2 text-label">Recent sessions</p>
            <Sessions accountId={account.id} />
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
