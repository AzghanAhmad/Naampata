"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Camera, Lock, MapPin } from "lucide-react";
import { Badge, Button, ButtonLink, Card, CardBody, CardSkeleton, ConfirmDialog, EmptyState, ErrorState, Field, Modal, Notice, Select, Tabs, Textarea } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { MediaImg } from "@/components/media-img";
import { LIMITS } from "@/constants/limits";
import { formatRelative } from "@/lib/format";
import { expiresIn, locationLine, NO_GUARANTEE, posterLine, reachBadge, RESPONDED_LABEL } from "@/features/requests/request-meta";
import type { LeadTab } from "@/services/business.service";
import type { ConsumerRequest } from "@/types/engagement";
import { useLeadActions, useLeads, useMarkLeadsSeen, useMyListing } from "../hooks/use-business";

const TABS: { value: LeadTab; label: string }[] = [
  { value: "NEW", label: "New" }, { value: "RESPONDED", label: "Responded" }, { value: "CLOSED", label: "Closed / Expired" }, { value: "DISMISSED", label: "Dismissed" }, { value: "SENT", label: "Sent" },
];
const UPGRADE = "Upgrade to Paid Plan to view full details and respond to requests.";

const respondSchema = z.object({ message: z.string().trim().min(1, "Write a message.").max(LIMITS.chat.text) });
type RespondValues = z.infer<typeof respondSchema>;

function RespondModal({ lead, onClose }: { lead: ConsumerRequest; onClose: () => void }) {
  const { respond } = useLeadActions();
  const [threadId, setThreadId] = useState<string | null>(null);
  const { register, handleSubmit, watch, formState: { errors } } = useForm<RespondValues>({ resolver: zodResolver(respondSchema), defaultValues: { message: "" } });
  return (
    <Modal open onClose={onClose} title={threadId ? "Response sent" : `Respond to “${lead.title}”`}>
      {threadId ? (
        <div className="space-y-4">
          <p className="text-body">Your message opened a chat with the customer.</p>
          <ButtonLink href={`/account/messages?thread=${threadId}`}>Open your chat</ButtonLink>
        </div>
      ) : (
        <form onSubmit={handleSubmit((v) => respond.mutate({ id: lead.id, message: v.message }, { onSuccess: (r) => setThreadId(r.threadId) }))} className="space-y-4" noValidate>
          <Field label="Your message" htmlFor="message" error={errors.message?.message} count={{ value: watch("message").length, max: LIMITS.chat.text }}>
            <Textarea id="message" rows={5} maxLength={LIMITS.chat.text} invalid={!!errors.message} {...register("message")} />
          </Field>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={respond.isPending}>Send</Button></div>
        </form>
      )}
    </Modal>
  );
}

const REPORT_REASONS = ["Fake", "Spam", "Scam", "Inappropriate", "Stolen photo or text (copyright)"];

function ReportModal({ lead, onClose }: { lead: ConsumerRequest; onClose: () => void }) {
  const { report } = useLeadActions();
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  return (
    <Modal open onClose={onClose} title="Report this request" footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={report.isPending} onClick={() => report.mutate({ id: lead.id, reason }, { onSuccess: onClose })}>Report</Button></>}>
      <Field label="Reason" htmlFor="rq-report"><Select id="rq-report" value={reason} onChange={(e) => setReason(e.target.value)}>{REPORT_REASONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
    </Modal>
  );
}

function LeadCard({ lead, paid, tab }: { lead: ConsumerRequest; paid: boolean; tab: LeadTab }) {
  const [responding, setResponding] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { dismiss, restore, block } = useLeadActions();
  const ended = lead.state !== "LIVE";
  // RQ 4.5.3: ended leads stay greyed with the badge that says why; responding is no longer possible.
  const endBadge = lead.state === "CLOSED" ? "Closed" : lead.state === "EXPIRED" ? "Expired" : lead.state === "DELETED" ? "Deleted" : lead.state === "REMOVED" ? "Removed" : null;
  return (
    <Card className={ended ? "opacity-70" : lead.unseen ? "border-brand-300 ring-1 ring-brand-200" : undefined}>
      <CardBody className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-card-title">{lead.title}</h3>
            <p className="mt-0.5 flex items-center gap-1 text-meta"><MapPin className="h-3.5 w-3.5" />{locationLine(lead.where)} · {posterLine(lead.where)} · {formatRelative(lead.createdAt)}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="brand">{reachBadge(lead.where)}</Badge>
            {lead.categories.map((c) => <Badge key={c} tone="navy">{c}</Badge>)}
            {lead.unseen && !ended && <Badge tone="success" dot>New</Badge>}
            {lead.wider && <Badge tone="warning">Wider match</Badge>}
            {lead.edited && <Badge tone="neutral">Edited</Badge>}
            {endBadge && <Badge tone="neutral">{endBadge}</Badge>}
          </div>
        </div>
        {paid && lead.photos.length > 0 && (
          <ul className="flex flex-wrap gap-2" aria-label="Request photos">
            {lead.photos.map((src, i) => <li key={src}><a href={src} target="_blank" rel="noreferrer"><MediaImg src={src} alt={`Request photo ${i + 1}`} className="h-24 w-24 rounded-xl border border-line object-cover" /></a></li>)}
          </ul>
        )}
        {!paid && (lead.photoCount ?? 0) > 0 && <p className="flex items-center gap-1.5 text-caption"><Camera className="h-3.5 w-3.5" aria-hidden />{lead.photoCount === 1 ? "1 photo attached" : `${lead.photoCount} photos attached`}. Upgrade to see them.</p>}
        {lead.wider && <p className="text-caption">Nobody in the customer&apos;s city matched, so this request was also sent to businesses in the same category elsewhere in the country.</p>}
        <p className="text-meta">{lead.budget && <>Budget: {lead.budget} · </>}{RESPONDED_LABEL(lead.responses)}{!ended && <> · {expiresIn(lead.expiresAt)}</>}</p>
        {paid ? (
          <>
            <p className="text-body" dir="auto">{lead.description}</p>
          </>
        ) : (
          <Notice tone="brand" action={<ButtonLink href="/account/business/plan" size="sm">See plans</ButtonLink>}><span className="flex items-center gap-2"><Lock className="h-4 w-4" />{UPGRADE}</span></Notice>
        )}
        <div className="flex flex-wrap gap-2">
          {lead.blocked ? <p className="text-meta">This listing can&apos;t reply to this poster.</p>
            : lead.responded ? <ButtonLink size="sm" href={`/account/messages?thread=${lead.threadId ?? ""}`}>{tab === "RESPONDED" ? "Open chat" : "Open your chat"}</ButtonLink>
            : paid && !ended && tab !== "DISMISSED" && <Button size="sm" onClick={() => setResponding(true)}>Respond</Button>}
          {/* RQ 4.5.1: one tap, no confirm. */}
          {tab !== "RESPONDED" && tab !== "DISMISSED" && !lead.responded && <Button size="sm" variant="outline" loading={dismiss.isPending} onClick={() => dismiss.mutate(lead.id)}>Dismiss</Button>}
          {tab === "DISMISSED" && <Button size="sm" variant="outline" loading={restore.isPending} onClick={() => restore.mutate(lead.id)}>Restore</Button>}
          {!ended && !lead.blocked && <Button size="sm" variant="ghost" onClick={() => setReporting(true)}>Report</Button>}
          {!ended && !lead.blocked && <Button size="sm" variant="ghost" loading={block.isPending} onClick={() => block.mutate(lead.id)}>Block</Button>}
        </div>
        {/* RQ 4.3.1: lead page only, once, quietly; also on the Free summary. */}
        <p className="text-caption">{NO_GUARANTEE}</p>
      </CardBody>
      {responding && <RespondModal lead={lead} onClose={() => setResponding(false)} />}
      {reporting && <ReportModal lead={lead} onClose={() => setReporting(false)} />}
    </Card>
  );
}

export function RequestsView() {
  const [tab, setTab] = useState<LeadTab>("NEW");
  const listing = useMyListing();
  const q = useLeads(tab);
  const { clear } = useLeadActions();
  const [clearing, setClearing] = useState(false);
  const paid = listing.data?.plan === "PAID";
  const seen = useMarkLeadsSeen();
  const unseen = (tab === "NEW" ? q.data : undefined)?.filter((l) => l.unseen).length ?? 0;
  // Opening the New tab marks what is listed as seen after a moment, so the sidebar count drops and the "New" tags stay visible for this visit.
  useEffect(() => {
    if (tab !== "NEW" || !unseen) return;
    const t = setTimeout(() => seen.mutate(), 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, unseen]);
  return (
    <>
      <PageHeader title="Customer requests" description="Requests from customers that match your listing." actions={<ButtonLink href="/account/requests/new" variant="outline">Post a request</ButtonLink>} />
      {unseen > 0 && <Notice tone="success" className="mb-4">{unseen === 1 ? "1 new customer request matches your listing." : `${unseen} new customer requests match your listing.`}</Notice>}
      <Tabs className="mb-4" items={TABS} value={tab} onChange={setTab} />
      {tab === "SENT" ? (
        <EmptyState title="Requests you posted" description="Requests your account posted are managed in My requests." action={<ButtonLink href="/account/requests" size="sm">Open My requests</ButtonLink>} />
      ) : q.isPending || listing.isPending ? <CardSkeleton lines={3} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.length === 0 ? (
        <EmptyState title="Nothing here yet" description={tab === "NEW" ? "New matching requests appear here." : "Nothing in this tab."} />
      ) : (
        <div className="space-y-4">
          {(tab === "NEW" || tab === "CLOSED") && <div className="flex justify-end"><Button size="sm" variant="outline" onClick={() => setClearing(true)}>Clear all</Button></div>}
          {q.data.map((l) => <LeadCard key={l.id} lead={l} paid={paid} tab={tab} />)}
        </div>
      )}
      <ConfirmDialog open={clearing} onClose={() => setClearing(false)} title={tab === "NEW" ? "Clear all new leads from your inbox?" : "Clear all closed and expired leads from your inbox?"} description="This can't be undone." confirmLabel="Clear all" loading={clear.isPending} onConfirm={() => clear.mutate(tab as "NEW" | "CLOSED", { onSuccess: () => setClearing(false) })} />
    </>
  );
}
