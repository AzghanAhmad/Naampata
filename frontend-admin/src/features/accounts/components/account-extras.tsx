"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Badge, Card, CardBody, CardHeader, CursorPagination, EmptyState, ErrorState, Field, Modal, Notice, Skeleton, Textarea } from "@/components/ui";
import { KeyValues } from "@/components/admin/key-values";
import { useCursor } from "@/hooks/use-cursor";
import { accountsService } from "@/services/accounts.service";
import { errorMessage } from "@/lib/api-client";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import type { AccountDetail, AccountExtras, ChatMessageRow, ChatThreadRow } from "@/types/account";
import { useAccountChats, useAccountHistory, useAccountNotes, useAccountPurchases, useAddNote } from "../hooks/use-accounts";

const link = "font-medium text-navy-700 hover:text-brand-700";

function money(minor: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
}

/** Trust score, ladder, totals, sign-in links, affiliate, referral and plan source (AP 4.6). All read-only. */
export function ExtrasCards({ account, extras }: { account: AccountDetail; extras: AccountExtras }) {
  const a = extras.analytics;
  return (
    <>
      <Card>
        <CardHeader title="Trust and ladder" description="Trust score is 0 to 100, the same number the Review Queue cards use. Each recorded violation is one ladder step." />
        <CardBody>
          <KeyValues
            rows={[
              { label: "Trust score", value: <span className="text-lg font-semibold">{extras.trustScore} / 100</span> },
              { label: "Ladder position", value: <span>{extras.ladder.label} <span className="text-caption">(step {extras.ladder.step + 1} of {extras.ladder.steps.length})</span></span> },
              { label: "Violations recorded", value: formatNumber(extras.violations.length) },
              { label: "Appeals", value: formatNumber(extras.appeals.length) },
            ]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Analytics totals" description="What the account has done on NAAMPATA." />
        <CardBody>
          <KeyValues
            columns={3}
            rows={[
              { label: "Sign-ins", value: formatNumber(a.logins) },
              { label: "Requests posted", value: formatNumber(a.requestsPosted) },
              { label: "Reviews written", value: formatNumber(a.reviewsWritten) },
              { label: "Chats started", value: formatNumber(a.chatsStarted) },
              { label: "Reports filed", value: formatNumber(a.reportsFiled) },
              { label: "Reports received", value: formatNumber(a.reportsReceived) },
              ...(a.listingViews !== null ? [{ label: "Listing views (its business)", value: formatNumber(a.listingViews) }] : []),
            ]}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Sign-in methods, affiliate and plan" description="Read-only. A plan changes only from a store purchase; no admin can change it." />
        <CardBody>
          <KeyValues
            rows={[
              { label: "Google linked", value: <Badge tone={extras.linked.google ? "success" : "neutral"}>{extras.linked.google ? "Linked" : "Not linked"}</Badge> },
              { label: "Apple linked", value: <Badge tone={extras.linked.apple ? "success" : "neutral"}>{extras.linked.apple ? "Linked" : "Not linked"}</Badge> },
              { label: "Is an affiliate", value: extras.affiliate ? <Link href={extras.affiliate.href} className={link}>Yes, code {extras.affiliate.code} ({extras.affiliate.status.toLowerCase()})</Link> : "No" },
              { label: "Referred by affiliate code", value: extras.referredByCode ?? "—" },
              { label: "Plan", value: account.business ? (extras.plan?.plan === "PAID" ? "Paid" : "Free") : "No business" },
              { label: "Plan source", value: extras.plan ? extras.plan.label : "—" },
            ]}
          />
          {extras.plan?.plan === "PAID" && extras.plan.source !== "STORE" && <Notice tone="warning" className="mt-3">This Paid plan did not come from a store purchase. It must be reset before launch.</Notice>}
        </CardBody>
      </Card>
    </>
  );
}

export function ViolationsTab({ extras }: { extras: AccountExtras }) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader title="Violations" description={`Ladder: ${extras.ladder.steps.join(" > ")}. Now at ${extras.ladder.label}.`} />
        {extras.violations.length === 0 ? (
          <EmptyState title="No violations recorded" />
        ) : (
          <ul className="divide-y divide-line">
            {extras.violations.map((v) => (
              <li key={v.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 text-sm">
                <span>
                  <Badge tone={v.kind === "BAN" ? "danger" : "warning"}>{v.kind.toLowerCase()}</Badge> {v.reason}
                  {v.kind === "BAN" && !v.confirmedAt && <span className="text-muted"> · waiting for a second admin</span>}
                  {v.href && <> · <Link href={v.href} className={link}>Open {v.targetType?.toLowerCase()}</Link></>}
                  {v.reportId && <> · <Link href={`/queues/review?report=${v.reportId}`} className={link}>Report</Link></>}
                </span>
                <time className="text-caption" dateTime={v.createdAt}>{formatDateTime(v.createdAt)}</time>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardHeader title="Appeals" />
        {extras.appeals.length === 0 ? (
          <EmptyState title="No appeals" />
        ) : (
          <ul className="divide-y divide-line">
            {extras.appeals.map((p) => (
              <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 text-sm">
                <span><Badge tone="neutral">{p.status.replace("_", " ").toLowerCase()}</Badge> <Link href={p.href} className={link}>{p.text.slice(0, 90)}{p.text.length > 90 ? "..." : ""}</Link></span>
                <time className="text-caption" dateTime={p.createdAt}>{formatDate(p.createdAt)}</time>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

export function PurchasesTab({ accountId }: { accountId: string }) {
  const q = useAccountPurchases(accountId);
  return (
    <Card>
      <CardHeader title="NAAMPATA purchase log" description="Verified app-store purchases recorded by NAAMPATA. Read-only: nothing here, and nothing else in the panel, can change a plan." />
      {q.isPending ? <div className="p-5"><Skeleton className="h-4 w-2/3" /></div> : q.isError ? <ErrorState description={errorMessage(q.error)} onRetry={() => q.refetch()} /> : q.data.length === 0 ? (
        <EmptyState title="No store purchases" description="This account has no verified purchase on record." />
      ) : (
        <ul className="divide-y divide-line">
          {q.data.map((p) => (
            <li key={p.id} className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-3 text-sm">
              <span>#{p.id.slice(0, 8)} · {p.store} · {p.productId} · {money(p.amountMinor, p.currency)} <Badge tone="neutral">{p.status.toLowerCase()}</Badge></span>
              <time className="text-caption" dateTime={p.purchasedAt}>{formatDateTime(p.purchasedAt)}</time>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ChatDialog({ accountId, thread, onClose }: { accountId: string; thread: ChatThreadRow; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [messages, setMessages] = useState<ChatMessageRow[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = async () => {
    setBusy(true);
    setError(null);
    try {
      setMessages((await accountsService.openChat(accountId, thread.id, reason.trim())).messages);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={`Chat: ${thread.customer} and ${thread.business}`}
      description="Opening a conversation is logged as Chat opened, with your name and this reason."
      footer={messages ? <Button variant="outline" onClick={onClose}>Close</Button> : (
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={open} loading={busy} disabled={reason.trim().length < 3}>Open and log</Button>
        </>
      )}
    >
      {messages ? (
        <ol className="max-h-96 space-y-2 overflow-y-auto text-sm">
          {messages.length === 0 && <li className="text-meta">No messages.</li>}
          {messages.map((m) => (
            <li key={m.id} className={m.fromBusiness ? "text-right" : ""}>
              <span className="inline-block max-w-[80%] rounded-xl bg-navy-50 px-3 py-2 text-left">{m.body}</span>
              <p className="text-caption">{m.fromBusiness ? "Business" : "Customer"} · {formatDateTime(m.createdAt)}</p>
            </li>
          ))}
        </ol>
      ) : (
        <Field label="Why are you opening this conversation?" htmlFor="chat-reason" required>
          <Textarea id="chat-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
        </Field>
      )}
      {error && <Notice tone="danger" className="mt-3">{error}</Notice>}
    </Modal>
  );
}

export function ChatsTab({ accountId }: { accountId: string }) {
  const q = useAccountChats(accountId);
  const [open, setOpen] = useState<ChatThreadRow | null>(null);
  return (
    <Card>
      <CardHeader title="Chats" description="The conversations of this account. The list shows no message text. Opening one asks for a reason and is logged." />
      {q.isPending ? <div className="p-5"><Skeleton className="h-4 w-2/3" /></div> : q.isError ? <ErrorState description={errorMessage(q.error)} onRetry={() => q.refetch()} /> : q.data.length === 0 ? (
        <EmptyState title="No chats" />
      ) : (
        <ul className="divide-y divide-line">
          {q.data.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm">
              <span>{t.customer} and {t.business} · {t.messages} messages · last {formatDateTime(t.lastMessageAt)}</span>
              <Button size="sm" variant="outline" onClick={() => setOpen(t)}>Open</Button>
            </li>
          ))}
        </ul>
      )}
      {open && <ChatDialog accountId={accountId} thread={open} onClose={() => setOpen(null)} />}
    </Card>
  );
}

export function NotesTab({ accountId }: { accountId: string }) {
  const q = useAccountNotes(accountId);
  const [text, setText] = useState("");
  const add = useAddNote(accountId, () => setText(""));
  return (
    <Card>
      <CardHeader title="Admin notes" description="Internal. The person never sees them. Each note keeps your name and the time, and adding one is logged." />
      <CardBody className="space-y-3">
        <Field label="New note" htmlFor="note-text">
          <Textarea id="note-text" rows={3} value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} />
        </Field>
        <Button onClick={() => add.mutate(text.trim())} loading={add.isPending} disabled={text.trim().length < 2}>Add note</Button>
      </CardBody>
      {q.isPending ? <div className="p-5"><Skeleton className="h-4 w-2/3" /></div> : q.isError ? <ErrorState description={errorMessage(q.error)} onRetry={() => q.refetch()} /> : q.data.length === 0 ? (
        <EmptyState title="No notes yet" />
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {q.data.map((n) => (
            <li key={n.id} className="px-5 py-3 text-sm">
              <p className="whitespace-pre-line">{n.body}</p>
              <p className="text-caption">{n.authorName} · {formatDateTime(n.createdAt)}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** History tab (AP 4.6): audit rows about this account, readable by an admin. Never empty once the account has been opened. */
export function HistoryTab({ accountId }: { accountId: string }) {
  const paging = useCursor();
  const q = useAccountHistory(accountId, paging.cursor);
  return (
    <Card>
      <CardHeader title="History" description="Every audit row about this account, newest first: who, what, why, and what changed." />
      {q.isPending ? (
        <div className="space-y-3 p-5"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div>
      ) : q.isError ? (
        <ErrorState description={errorMessage(q.error)} onRetry={() => q.refetch()} />
      ) : (
        <>
          {q.data.rows.length === 0 ? <EmptyState title="No history yet" /> : (
            <ol className="divide-y divide-line">
              {q.data.rows.map((h) => (
                <li key={h.id} className="px-5 py-3 text-sm">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span><span className="font-medium">{h.actionLabel}</span> <span className="text-muted">· {h.actorName}</span></span>
                    <time className="text-caption" dateTime={h.at}>{formatDateTime(h.at)}</time>
                  </div>
                  {h.reason && <p className="text-meta">Reason: {h.reason}</p>}
                  {(h.oldValue || h.newValue) && <p className="text-caption break-all">{h.oldValue ?? "—"} {"->"} {h.newValue ?? "—"}</p>}
                </li>
              ))}
            </ol>
          )}
          {(paging.hasPrevious || q.data.nextCursor) && (
            <div className="border-t border-line">
              <CursorPagination hasPrevious={paging.hasPrevious} hasNext={Boolean(q.data.nextCursor)} onPrevious={paging.previous} onNext={() => paging.next(q.data.nextCursor)} loading={q.isFetching} summary={`${q.data.total} rows · page ${paging.page}`} />
            </div>
          )}
        </>
      )}
    </Card>
  );
}
