"use client";

import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Star } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { AttachButton, AttachmentStrip, Badge, Button, Card, EmptyState, ErrorState, Field, Modal, Select, TableSkeleton, Tabs, Textarea, toast, useImageAttachments, type BadgeTone } from "@/components/ui";
import { reviewService } from "@/services/review.service";
import { errorMessage } from "@/lib/api-client";
import { useCanPost } from "@/features/account/use-can-post";
import { usePostGuard } from "@/features/account/use-post-guard";
import { copyFiles } from "@/features/account/safety-agreement";
import { DecidedByLine } from "@/features/legal/decided-by-line";
import { POLICY } from "@/constants/policy";
import { LIMITS } from "@/constants/limits";
import { cn } from "@/lib/cn";
import { REVIEW_TARGETS, type MyReview, type ReviewState, type ReviewTarget } from "@/types/engagement";

const STATE: Record<ReviewState, { label: string; tone: BadgeTone }> = {
  CHECKING: { label: "Checking", tone: "warning" },
  PUBLISHED: { label: "Published", tone: "success" },
  REMOVED: { label: "Removed", tone: "danger" },
  DELETED: { label: "Deleted", tone: "neutral" },
};

const label = (t: ReviewTarget) => REVIEW_TARGETS.find((x) => x.value === t)?.label ?? t;

type Filter = "ALL" | ReviewTarget;
const FILTERS: { value: Filter; label: string }[] = [{ value: "ALL", label: "All" }, ...REVIEW_TARGETS.map((t) => ({ value: t.value, label: t.value === "OPPORTUNITY" ? "Opportunities" : `${t.label}s` }))];

/** RV 3.3: edit within 24 hours of posting, delete any time. The API enforces the window as well. */
export default function MyReviewsPage() {
  const qc = useQueryClient();
  const { canPost } = useCanPost();
  const { guard } = usePostGuard();
  const list = useQuery({ queryKey: ["my-reviews"], queryFn: reviewService.mine });
  const [filter, setFilter] = useState<Filter>("ALL");
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<MyReview | null>(null);
  const [stars, setStars] = useState("5");
  const [text, setText] = useState("");
  const done = () => qc.invalidateQueries({ queryKey: ["my-reviews"] });
  const save = useMutation({
    mutationFn: () => reviewService.edit(editing!.id, { stars: Number(stars), text }),
    onSuccess: () => { toast.success("Review updated"); setEditing(null); void done(); },
    onError: (e) => toast.error("Couldn't save", errorMessage(e)),
  });
  const del = useMutation({
    mutationFn: (id: string) => reviewService.remove(id),
    onSuccess: () => { toast.success("Review deleted"); void done(); },
    onError: (e) => toast.error("Couldn't delete", errorMessage(e)),
  });

  const rows = (list.data ?? []).filter((r) => filter === "ALL" || r.target === filter);

  return (
    <>
      <PageHeader
        title="My reviews"
        description="Reviews you wrote about businesses and their offers, events, auctions and opportunities."
        actions={<Button onClick={() => setAdding(true)} disabled={!canPost}><Plus className="h-4 w-4" /> Add review</Button>}
      />
      <Tabs variant="pill" className="mb-4 w-fit max-w-full" items={FILTERS} value={filter} onChange={setFilter} />
      <Card className="overflow-hidden">
        {list.isLoading ? <TableSkeleton rows={3} cols={2} /> : list.isError ? <ErrorState onRetry={() => list.refetch()} /> : rows.length === 0 ? (
          <EmptyState
            title={filter === "ALL" ? "No reviews yet" : "No reviews in this category"}
            description="Share your experience to help other people choose well."
            action={<Button onClick={() => setAdding(true)} disabled={!canPost}><Plus className="h-4 w-4" /> Add review</Button>}
          />
        ) : (
          <ul className="divide-y divide-line">
            {rows.map((r) => {
              const editable = r.state !== "REMOVED" && Date.now() <= Date.parse(r.editableUntil);
              return (
                <li key={r.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                      <Badge tone="navy">{label(r.target)}</Badge>
                      {r.targetName ?? r.businessName}
                      <Badge tone={STATE[r.state].tone}>{STATE[r.state].label}</Badge>
                    </p>
                    {r.target !== "BUSINESS" && <p className="text-caption">{r.businessName}</p>}
                    <p className="text-caption">{"★".repeat(r.stars)}{"☆".repeat(5 - r.stars)} · {new Date(r.createdAt).toLocaleDateString()}</p>
                    {r.text && <p className="mt-1 text-sm">{r.text}</p>}
                    {r.images && r.images.length > 0 && (
                      <ul className="mt-2 flex flex-wrap gap-2">
                        {r.images.map((src, i) => (
                          <li key={src}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={src} alt={`Photo ${i + 1} of your review`} className="h-16 w-16 rounded-xl border border-line object-cover" />
                          </li>
                        ))}
                      </ul>
                    )}
                    {r.state === "REMOVED" && (
                      <div className="mt-1"><DecidedByLine decidedBy={r.decidedBy} /><Link href={`/account/appeals/new?item=${r.id}`} className="text-sm font-medium text-brand-600 hover:underline">Appeal</Link></div>
                    )}
                    {!editable && r.state !== "REMOVED" && <p className="text-caption">Editing is open for {POLICY.REVIEW_EDIT_HOURS} hours after your review is public.</p>}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" variant="outline" disabled={!editable || !canPost} onClick={() => { setEditing(r); setStars(String(r.stars)); setText(r.text); }}>Edit</Button>
                    <Button size="sm" variant="ghost" loading={del.isPending && del.variables === r.id} onClick={() => del.mutate(r.id)}>Delete</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {adding && <AddReviewModal onClose={() => setAdding(false)} onDone={() => { setAdding(false); void done(); }} />}

      {editing && (
        <Modal open onClose={() => setEditing(null)} title="Edit review" footer={<><Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button><Button loading={save.isPending} onClick={() => guard(() => save.mutate())}>Save</Button></>}>
          {/* L13: the edit window is no longer printed in the Terms, so the editor says how long it is open. */}
          <p className="text-caption">Editing is open for {POLICY.REVIEW_EDIT_HOURS} hours after your review is public.</p>
          <Field label="Rating" htmlFor="my-rv-stars"><Select id="my-rv-stars" value={stars} onChange={(e) => setStars(e.target.value)}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
          <Field label="Your review" htmlFor="my-rv-text"><Textarea id="my-rv-text" rows={4} value={text} onChange={(e) => setText(e.target.value)} /></Field>
        </Modal>
      )}
    </>
  );
}

/** Pick what you are reviewing (a business, or one kind of item), then rate, write and add photos. */
function AddReviewModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const { guard } = usePostGuard();
  const [target, setTarget] = useState<ReviewTarget>("BUSINESS");
  const [targetId, setTargetId] = useState("");
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  const [tried, setTried] = useState(false);
  const photos = useImageAttachments(LIMITS.review.photos);
  const noun = REVIEW_TARGETS.find((t) => t.value === target)!.noun;

  const options = useQuery({ queryKey: ["review-targets", target], queryFn: () => reviewService.targets(target) });
  const create = useMutation({
    mutationFn: () => reviewService.create({ target, targetId, stars, text: text.trim(), files: photos.files }),
    onSuccess: (r) => {
      toast.success("Review sent", r.review.state === "CHECKING" ? "It will appear once it has been checked." : "Thank you for your review.");
      // NO BACKEND YET: upload endpoint, so picked photos are not sent.
      if (r.photosDropped) toast.info(reviewService.NO_UPLOAD);
      onDone();
    },
    onError: (e) => toast.error("Couldn't post", errorMessage(e)),
  });

  const missingTarget = !targetId;
  const missingStars = stars < 1;
  const submit = () => {
    setTried(true);
    if (missingTarget || missingStars) return;
    guard(() => create.mutate());
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Add a review"
      description="Choose what you're reviewing, then tell people about it."
      footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={create.isPending} onClick={submit}>Post review</Button></>}
    >
      <div className="space-y-4">
        <Field label="What are you reviewing?" htmlFor="rv-target" required>
          <Select id="rv-target" value={target} onChange={(e) => { setTarget(e.target.value as ReviewTarget); setTargetId(""); }}>
            {REVIEW_TARGETS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </Select>
        </Field>
        <Field label={`Which ${noun}?`} htmlFor="rv-target-id" required error={tried && missingTarget ? `Choose the ${noun} you're reviewing.` : options.isError ? "Couldn't load this list. Close and try again." : undefined} hint={options.data?.length === 0 ? `No ${noun} is open for reviews yet.` : undefined}>
          <Select id="rv-target-id" value={targetId} disabled={options.isLoading} invalid={tried && missingTarget} onChange={(e) => setTargetId(e.target.value)}>
            <option value="">{options.isLoading ? "Loading…" : `Choose a ${noun}`}</option>
            {options.data?.map((o) => <option key={o.id} value={o.id}>{o.name} · {o.subtitle}</option>)}
          </Select>
        </Field>

        <fieldset>
          <legend className="text-label">Your rating <span className="text-brand-600">*</span></legend>
          <div className="mt-2 flex gap-1" role="radiogroup">
            {[1, 2, 3, 4, 5].map((s) => (
              <button key={s} type="button" role="radio" aria-checked={stars === s} aria-label={`${s} star${s > 1 ? "s" : ""}`} onClick={() => setStars(s)} className="rounded-lg p-1 hover:bg-brand-50">
                <Star className={cn("h-7 w-7", s <= stars ? "fill-brand-500 text-brand-500" : "text-slate-300")} />
              </button>
            ))}
          </div>
          {tried && missingStars && <p role="alert" className="mt-1 text-xs font-medium text-danger">Choose a star rating.</p>}
        </fieldset>

        <Field label="Your review" htmlFor="rv-text" count={{ value: text.length, max: LIMITS.review.text }}>
          <Textarea id="rv-text" rows={5} maxLength={LIMITS.review.text} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>

        <div className="space-y-2">
          <p className="text-label">Photos <span className="font-normal text-muted">(optional, up to {LIMITS.review.photos})</span></p>
          <div className="flex flex-wrap items-center gap-3">
            <AttachButton onPick={(f) => { const kept = copyFiles(f); guard(() => photos.add(kept)); }} disabled={photos.full} label="Add photos" />
            <AttachmentStrip items={photos.items} onRemove={photos.remove} />
          </div>
          {photos.error && <p role="alert" className="text-xs font-medium text-danger">{photos.error}</p>}
          {photos.items.length > 0 && <p className="text-caption">Photo upload is coming soon. Your review will be posted without these photos.</p>}
        </div>

        <p className="text-caption">Your review will be public with your name. You can edit it for {POLICY.REVIEW_EDIT_HOURS} hours after it is public.</p>
      </div>
    </Modal>
  );
}
