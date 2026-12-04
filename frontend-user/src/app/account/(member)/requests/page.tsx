"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { MediaImg } from "@/components/media-img";
import { Badge, Button, ButtonLink, CardSkeleton, ConfirmDialog, EmptyState, ErrorState, Modal, Notice, Tabs, toast, type BadgeTone } from "@/components/ui";
import { DecidedByLine } from "@/features/legal/decided-by-line";
import { userService } from "@/services/user.service";
import { errorMessage } from "@/lib/api-client";
import { expiresIn, locationLine, reachBadge, RESPONDED_LABEL } from "@/features/requests/request-meta";
import type { ConsumerRequest, RequestState } from "@/types/engagement";

const STATE: Partial<Record<RequestState, { label: string; tone: BadgeTone }>> = {
  PENDING: { label: "Checking…", tone: "info" },
  LIVE: { label: "Live", tone: "success" },
  CLOSED: { label: "Closed", tone: "navy" },
  EXPIRED: { label: "Expired", tone: "neutral" },
  REMOVED: { label: "Removed", tone: "danger" },
};
const FLAG: Record<NonNullable<ConsumerRequest["flag"]>, { label: string; tone: BadgeTone }> = {
  UNDER_REVIEW: { label: "Under review", tone: "warning" },
  HIDDEN: { label: "Hidden — under review", tone: "danger" },
  RULE_HIDDEN: { label: "Hidden — under review", tone: "danger" },
};

export default function MyRequestsPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<"active" | "closed">("active");
  const [confirm, setConfirm] = useState<{ kind: "solve" | "delete" | "clear"; r?: ConsumerRequest } | null>(null);
  const [reviewPrompt, setReviewPrompt] = useState(false);
  const requests = useQuery({ queryKey: ["my-requests"], queryFn: userService.requests });
  const done = () => { qc.invalidateQueries({ queryKey: ["my-requests"] }); setConfirm(null); };
  const solve = useMutation({
    mutationFn: userService.closeRequest,
    onSuccess: () => { const had = (confirm?.r?.responses ?? 0) > 0; done(); toast.success("Marked as solved"); if (had) setReviewPrompt(true); },
    onError: (e) => toast.error("Couldn't update", errorMessage(e)),
  });
  const remove = useMutation({ mutationFn: userService.deleteRequest, onSuccess: () => { done(); toast.success("Request deleted"); } });
  const clear = useMutation({ mutationFn: userService.clearClosedRequests, onSuccess: () => { done(); toast.success("Cleared"); } });

  const all = (requests.data ?? []).filter((r) => r.state !== "DELETED" && r.state !== "ARCHIVED");
  const isActive = (r: ConsumerRequest) => r.state === "LIVE" || r.state === "PENDING";
  const rows = all.filter((r) => (tab === "active" ? isActive(r) : !isActive(r)));
  const clearable = all.some((r) => r.state === "CLOSED" || r.state === "EXPIRED");

  return (
    <>
      <PageHeader
        title="My requests"
        description="Tell matching businesses what you need. Requests are private: only matched businesses see them."
        actions={<ButtonLink href="/account/requests/new"><Plus className="h-4 w-4" /> Post a Request</ButtonLink>}
      />
      <Tabs items={[{ value: "active", label: "Active" }, { value: "closed", label: "Closed / Expired / Removed" }]} value={tab} onChange={setTab} className="mb-4" />
      {tab === "closed" && clearable && <div className="mb-3 flex justify-end"><Button size="sm" variant="outline" onClick={() => setConfirm({ kind: "clear" })}>Clear closed and expired</Button></div>}
      {requests.isLoading ? (
        <div className="space-y-3"><CardSkeleton /><CardSkeleton /></div>
      ) : requests.isError ? (
        <ErrorState onRetry={() => requests.refetch()} />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-line bg-surface"><EmptyState title={tab === "active" ? "No active requests" : "Nothing here"} description="Post a request and matching businesses can respond." action={<ButtonLink href="/account/requests/new">Post a Request</ButtonLink>} /></div>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => {
            const st = STATE[r.state];
            // Rule 3.12.5.1: Repost is locked while Under Review or Emergency-hidden; Close and Delete never are.
            const locked = r.flag === "UNDER_REVIEW" || r.flag === "HIDDEN";
            const canRepost = !locked && (r.state === "CLOSED" || r.state === "EXPIRED" || (r.state === "LIVE" && r.flag === "RULE_HIDDEN"));
            return (
              <li key={r.id} className={isActive(r) ? "rounded-2xl border border-line bg-surface p-5 shadow-card" : "rounded-2xl border border-line bg-surface p-5 opacity-80"}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-card-title">{r.title}{r.edited && <span className="ml-2 align-middle text-caption font-normal">Edited</span>}</h2>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <Badge tone="brand">{reachBadge(r.where)}</Badge>
                      {r.categories.map((c) => <Badge key={c} tone="navy">{c}</Badge>)}
                    </div>
                    <p className="mt-1 text-caption">{locationLine(r.where)}{r.where.kind === "CITIES" && r.where.radiusKm ? ` · ${r.where.radiusKm} km` : ""}{r.budget ? ` · Budget ${r.budget}` : ""}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {st && <Badge tone={st.tone}>{st.label}</Badge>}
                    {r.flag && <Badge tone={FLAG[r.flag].tone}>{FLAG[r.flag].label}</Badge>}
                  </div>
                </div>
                {r.held && <Notice tone="info" className="mt-3">This is taking a little longer than usual. We&apos;ll let you know as soon as your request is live.</Notice>}
                <p className="mt-2 line-clamp-2 text-sm text-muted">{r.description}</p>
                {r.photos.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2" aria-label="Your photos">
                    {r.photos.map((src, i) => <li key={src}><a href={src} target="_blank" rel="noreferrer"><MediaImg src={src} alt={`Your photo ${i + 1}`} className="h-16 w-16 rounded-lg border border-line object-cover" /></a></li>)}
                  </ul>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-caption">{`${r.matchedCount !== undefined ? `Sent to ${r.matchedCount} ${r.matchedCount === 1 ? "business" : "businesses"} · ` : ""}${RESPONDED_LABEL(r.responses)}`}{r.state === "LIVE" ? ` · ${expiresIn(r.expiresAt)}` : ""}</p>
                  <div className="flex flex-wrap gap-2">
                    {r.responses > 0 && r.state !== "REMOVED" && <ButtonLink href="/account/messages" variant="outline" size="sm">View responses</ButtonLink>}
                    {r.state === "LIVE" && <Button size="sm" variant="secondary" onClick={() => setConfirm({ kind: "solve", r })}>Mark as Solved</Button>}
                    {r.state === "LIVE" && !locked && <ButtonLink size="sm" variant="outline" href={`/account/requests/${r.id}/edit`}>Edit</ButtonLink>}
                    {canRepost && <ButtonLink size="sm" variant="outline" href={`/account/requests/new?from=${r.id}`}>Repost</ButtonLink>}
                    {r.state !== "REMOVED" && <Button size="sm" variant="ghost" onClick={() => setConfirm({ kind: "delete", r })}>Delete</Button>}
                  </div>
                </div>
                {r.state === "REMOVED" && (
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    <DecidedByLine decidedBy={r.decidedBy} />
                    <ButtonLink size="sm" variant="outline" href={`/account/appeals/new?item=${r.removalReason === "COPYRIGHT" ? `copyright-${r.id}` : r.id}`}>Appeal</ButtonLink>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm && (confirm.kind === "clear" ? clear.mutate() : confirm.r && (confirm.kind === "solve" ? solve.mutate(confirm.r.id) : remove.mutate(confirm.r.id)))}
        loading={solve.isPending || remove.isPending || clear.isPending}
        tone={confirm?.kind === "solve" ? "default" : "danger"}
        title={confirm?.kind === "clear" ? "Clear your closed and expired requests?" : confirm?.kind === "delete" ? "Delete this request?" : "Mark as Solved?"}
        description={confirm?.kind === "clear" ? "This can't be undone." : confirm?.kind === "delete" ? "Businesses will no longer see it. Existing chats stay. It still counts toward today's posting limit." : "Businesses can no longer respond to it."}
        confirmLabel={confirm?.kind === "clear" ? "Clear" : confirm?.kind === "delete" ? "Delete" : "Mark as Solved"}
      />
      {/* RQ 10 row 12: once, only when at least one business responded. */}
      <Modal open={reviewPrompt} onClose={() => setReviewPrompt(false)} title="Did you hire a business from NAAMPATA?" footer={<><Button variant="outline" onClick={() => setReviewPrompt(false)}>Not now</Button><ButtonLink href="/account/messages">Leave a review</ButtonLink></>}>
        <p className="text-body">Leave them a review — it helps others choose.</p>
        {/* TODO(spec): RV 3.2 opens a review screen with a picker of the businesses that responded; no such screen exists yet. */}
      </Modal>
    </>
  );
}
