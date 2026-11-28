"use client";

import { useParams } from "next/navigation";
import { UserSearch } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Can } from "@/components/auth/can";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { StateBadge } from "@/components/admin/state-badge";
import { KeyValues } from "@/components/admin/key-values";
import { Button, ButtonLink, Card, CardBody, CardHeader, Notice } from "@/components/ui";
import { useAssignTicket, useCloseTicket, useTicket } from "@/features/support/hooks/use-support";
import { usePermission } from "@/hooks/use-permission";
import { useSessionStore } from "@/stores/session.store";

import { ReplyComposer } from "@/features/support/components/reply-composer";
import { cn } from "@/lib/cn";
import { formatDateTime, timeAgo } from "@/lib/format";
import { SUPPORT_AUTO_CLOSE_DAYS } from "@/constants/reasons";

export default function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const query = useTicket(id);
  const canReply = usePermission("support.reply");
  const canManage = usePermission("support.manage");
  const adminId = useSessionStore((s) => s.session?.adminId);
  const close = useCloseTicket(id);
  const assign = useAssignTicket(id);
  return (
    <RequirePermission permission="support.read">
      <QueryBoundary query={query}>
        {(t) => (
          <>
            <PageHeader
              back={{ href: "/support", label: "Support Inbox" }}
              title={<span className="flex flex-wrap items-center gap-3">{t.subject} <StateBadge state={t.state} /></span>}
              description={`${t.number} · opened ${timeAgo(t.createdAt)}`}
              actions={
                t.accountId ? (
                  <Can permission="OPEN_ACCOUNT_FROM_TICKET">
                    <ButtonLink href={`/support/${t.id}/account`} variant="outline">
                      <UserSearch className="h-4 w-4" aria-hidden /> Open account
                    </ButtonLink>
                  </Can>
                ) : null
              }
            />
            <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
              <div className="min-w-0 space-y-6">
                <Card>
                  <CardHeader title="Conversation" />
                  <ol className="space-y-4 p-5">
                    <li className="rounded-xl bg-canvas px-4 py-3">
                      <p className="text-caption">{t.fromName} · {formatDateTime(t.createdAt)}</p>
                      <p className="mt-1 text-sm whitespace-pre-wrap">{t.message}</p>
                    </li>
                    {t.replies.map((r) => (
                      <li key={r.id} className={cn("rounded-xl px-4 py-3", r.fromUser ? "bg-canvas" : "ml-6 border border-navy-100 bg-navy-50/60")}>
                        <p className="text-caption">
                          {r.fromUser ? r.author : `${r.author} (NAAMPATA)`} · {formatDateTime(r.at)}
                          {r.joined && " · second message, joined this open ticket"}
                        </p>
                        <p className="mt-1 text-sm whitespace-pre-wrap">{r.body}</p>
                        {r.images && r.images.length > 0 && (
                          <ul className="mt-2 flex flex-wrap gap-2">
                            {r.images.map((src, i) => (
                              <li key={src}>
                                <a href={src} target="_blank" rel="noopener noreferrer">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img src={src} alt={`Attachment ${i + 1}`} className="h-24 w-24 rounded-xl border border-line object-cover" />
                                </a>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ol>
                </Card>
                <Card>
                  <CardHeader title="Reply" />
                  <CardBody>
                    {t.state === "Closed" ? (
                      <Notice tone="info">This ticket is closed. A new message from the person opens a new ticket. It is purged 12 months after it closed (Rulebook 11.3).</Notice>
                    ) : canReply ? (
                      <ReplyComposer ticketId={t.id} ticketNumber={t.number} />
                    ) : (
                      <Notice tone="info">Your roles can read this ticket but not answer it.</Notice>
                    )}
                  </CardBody>
                </Card>
              </div>
              <Card className="h-fit">
                <CardHeader title="Ticket" />
                <CardBody>
                  <KeyValues
                    columns={1}
                    rows={[
                      { label: "Number", value: t.number },
                      { label: "From", value: `${t.fromName} <${t.fromEmail}>` },
                      { label: "Account ID", value: t.accountId ?? "Guest (not signed in)" },
                      { label: "Topic", value: `${t.topic} (the sender's own choice; never changed by an agent)` },
                      { label: "State", value: <StateBadge state={t.state} /> },
                      { label: "Assigned agent", value: t.assignedAgent ?? "Unassigned" },
                      { label: "Last activity", value: formatDateTime(t.lastActivityAt) },
                      ...(t.state === "Answered"
                        ? [{ label: "Closes by itself", value: `${formatDateTime(new Date(new Date(t.lastActivityAt).getTime() + SUPPORT_AUTO_CLOSE_DAYS * 86_400_000).toISOString())} unless the person writes back` }]
                        : []),
                    ]}
                  />
                  {canManage && t.state !== "Closed" && (
                    <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                      {adminId && t.assignedAdminId !== adminId && (
                        <Button size="sm" variant="outline" loading={assign.isPending} onClick={() => assign.mutate(adminId)}>Assign to me</Button>
                      )}
                      {t.assignedAdminId && (
                        <Button size="sm" variant="ghost" loading={assign.isPending} onClick={() => assign.mutate(null)}>Unassign</Button>
                      )}
                      <Button size="sm" variant="danger" loading={close.isPending} onClick={() => close.mutate()}>Close ticket</Button>
                    </div>
                  )}
                </CardBody>
              </Card>
            </div>
          </>
        )}
      </QueryBoundary>
    </RequirePermission>
  );
}
