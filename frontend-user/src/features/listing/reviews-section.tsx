"use client";

import { useState } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { MessageSquareReply, PenLine, Star, ThumbsUp } from "lucide-react";
import { Button, CardSkeleton, EmptyState, ErrorState, Field, LoadMore, Modal, Select, Textarea, toast, AttachButton, AttachmentStrip, useImageAttachments } from "@/components/ui";
import { Stars } from "@/components/business/rating";
import { listingService } from "@/services/listing.service";
import { reviewService } from "@/services/review.service";
import { useAuthStore } from "@/stores/auth.store";
import { LIMITS } from "@/constants/limits";
import { errorMessage } from "@/lib/api-client";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { Listing } from "@/types/listing";
import type { ReviewSort } from "@/types/engagement";

const SORTS: { value: ReviewSort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "highest", label: "Highest rating" },
  { value: "lowest", label: "Lowest rating" },
  { value: "photos", label: "With photos" },
];

export function ReviewsSection({ listing }: { listing: Pick<Listing, "id" | "name" | "rating"> }) {
  const [sort, setSort] = useState<ReviewSort>("newest");
  const [writing, setWriting] = useState(false);
  const [reportId, setReportId] = useState<string | null>(null);
  const { status, user } = useAuthStore();
  // BL 4C.3: an account can never review a listing it owns.
  const own = user?.listingId === listing.id;
  const router = useRouter();
  const pathname = usePathname();

  const reviews = useInfiniteQuery({
    queryKey: ["reviews", listing.id, sort],
    queryFn: ({ pageParam }) => listingService.getReviews(listing.id, sort, pageParam, listing.name),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const rows = reviews.data?.pages.flatMap((p) => p.items) ?? [];
  const { average, count, breakdown } = listing.rating;

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="scroll-mt-24">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="reviews-title" className="text-section-title">Reviews</h2>
        {!own && (
          <Button variant="outline" size="sm" onClick={() => (status === "authenticated" ? setWriting(true) : router.push(`/login?returnTo=${encodeURIComponent(pathname)}`))}>
            <PenLine className="h-4 w-4" /> Write a review
          </Button>
        )}
      </div>

      <div className="mt-4 grid gap-6 rounded-2xl border border-line bg-surface p-5 shadow-card sm:grid-cols-[200px_1fr]">
        <div className="text-center sm:text-left">
          {count > 0 ? (
            <>
              <p className="text-4xl font-semibold text-ink">{average.toFixed(1)}</p>
              <Stars value={average} size="md" />
              <p className="mt-1 text-meta">({count.toLocaleString()}) {count === 1 ? "review" : "reviews"}</p>
            </>
          ) : (
            <p className="text-meta">No reviews yet</p>
          )}
        </div>
        {count > 0 && <ul className="space-y-1.5" aria-label="Star breakdown">
          {([5, 4, 3, 2, 1] as const).map((s) => {
            const n = breakdown[s];
            const pct = count ? Math.round((n / count) * 100) : 0;
            return (
              <li key={s} className="flex items-center gap-3 text-sm">
                <span className="flex w-8 items-center gap-0.5 text-muted">{s}<Star className="h-3 w-3" aria-hidden /></span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <span className="block h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} />
                </span>
                <span className="w-10 text-right text-caption tabular-nums">{n}</span>
              </li>
            );
          })}
        </ul>}
      </div>

      {count > 0 && (
        <div className="mt-4 flex justify-end">
          <label htmlFor="review-sort" className="sr-only">Sort reviews</label>
          <Select id="review-sort" className="w-40" value={sort} onChange={(e) => setSort(e.target.value as ReviewSort)}>
            {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
        </div>
      )}

      <div className="mt-4">
        {reviews.isLoading ? (
          <div className="space-y-3"><CardSkeleton /><CardSkeleton /></div>
        ) : reviews.isError ? (
          <ErrorState onRetry={() => reviews.refetch()} />
        ) : rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line"><EmptyState title="No reviews yet" description={`Be the first to review ${listing.name}.`} /></div>
        ) : (
          <ul className="space-y-3">
            {rows.map((r) => (
              <li key={r.id} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-navy-100 text-sm font-semibold text-navy-800" aria-hidden>{r.authorName.charAt(0)}</span>
                    <div>
                      <p className="text-sm font-semibold" dir="auto">{r.authorName}</p>
                      <p className="text-caption">{formatDate(r.createdAt)}{r.edited && " · Edited"}</p>
                    </div>
                  </div>
                  <Stars value={r.stars} />
                </div>
                {/* User text is always rendered as plain text (TS 6.10). */}
                {r.text && <p className="mt-3 text-body whitespace-pre-line" dir="auto">{r.text}</p>}
                {r.photos.length > 0 && (
                  <div className="mt-3 flex gap-2">
                    {r.photos.map((p) => (
                      <div key={p} className="relative h-20 w-20 overflow-hidden rounded-xl"><Image src={p} alt="Review photo" fill sizes="80px" className="object-cover" /></div>
                    ))}
                  </div>
                )}
                {r.reply && (
                  <div className="mt-4 rounded-xl border-l-4 border-brand-500 bg-canvas px-4 py-3">
                    <p className="flex items-center gap-1.5 text-sm font-semibold"><MessageSquareReply className="h-4 w-4 text-brand-600" />Reply from {r.reply.businessName}</p>
                    <p className="text-caption">{formatDate(r.reply.at)}{r.reply.edited && " · Edited"}</p>
                    <p className="mt-1 text-sm whitespace-pre-line text-muted" dir="auto">{r.reply.text}</p>
                  </div>
                )}
                <div className="mt-3 flex gap-2">
                  <HelpfulButton reviewId={r.id} initial={r.helpfulCount} initiallyOn={r.markedHelpful} disabled={own || !!r.mine} onGuest={() => router.push(`/login?returnTo=${encodeURIComponent(pathname)}`)} signedIn={status === "authenticated"} />
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (status !== "authenticated") return router.push(`/login?returnTo=${encodeURIComponent(pathname)}`);
                      setReportId(r.id);
                    }}
                  >
                    Report
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <LoadMore hasMore={!!reviews.hasNextPage} loading={reviews.isFetchingNextPage} onClick={() => reviews.fetchNextPage()} />
      </div>

      {reportId && <ReviewReportModal reviewId={reportId} onClose={() => setReportId(null)} />}
      {writing && <WriteReviewModal listingId={listing.id} listingName={listing.name} onClose={() => setWriting(false)} />}
    </section>
  );
}

/** RV 6.5: one vote per account, not on your own listing's reviews, guests cannot vote; tap again removes it. */
function HelpfulButton({ reviewId, initial, initiallyOn, disabled, signedIn, onGuest }: { reviewId: string; initial: number; initiallyOn: boolean; disabled: boolean; signedIn: boolean; onGuest: () => void }) {
  const [vote, setVote] = useState<{ on: boolean; count: number }>({ on: initiallyOn, count: initial });
  const toggle = useMutation({
    mutationFn: () => reviewService.helpful(reviewId),
    onSuccess: (r) => setVote({ on: r.helpful, count: r.helpfulCount }),
    onError: (e) => toast.info(errorMessage(e)),
  });
  return (
    <Button variant="ghost" size="sm" aria-pressed={vote.on} disabled={disabled} loading={toggle.isPending} onClick={() => (signedIn ? toggle.mutate() : onGuest())}>
      <ThumbsUp className={cn("h-4 w-4", vote.on && "fill-brand-500 text-brand-500")} /> Helpful · {vote.count}
    </Button>
  );
}

// RV 8.2: the shared reasons plus two review-specific ones.
const REPORT_REASONS = ["Fake", "Spam", "Scam", "Inappropriate", "Stolen photo or text (copyright)", "Not a real customer", "Not about this business or item"];

export function ReviewReportModal({ reviewId, onClose }: { reviewId: string; onClose: () => void }) {
  const [reason, setReason] = useState(REPORT_REASONS[0]);
  const [note, setNote] = useState("");
  const send = useMutation({
    mutationFn: () => listingService.reportReview(reviewId, reason, note.trim() || undefined),
    onSuccess: () => { toast.success("Report received", "Our team will look at this review."); onClose(); },
    onError: (e) => toast.error("Couldn't send the report", errorMessage(e)),
  });
  return (
    <Modal open onClose={onClose} title="Report this review" description="Reviews are removed only by our team, under the review rules." footer={<><Button variant="outline" onClick={onClose}>Cancel</Button><Button loading={send.isPending} onClick={() => send.mutate()}>Report</Button></>}>
      <div className="space-y-3">
        <Field label="Reason" htmlFor="rv-report"><Select id="rv-report" value={reason} onChange={(e) => setReason(e.target.value)}>{REPORT_REASONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
        <Field label="Note (optional)" htmlFor="rv-report-note" count={{ value: note.length, max: 500 }}>
          <Textarea id="rv-report-note" rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

const reviewSchema = z.object({
  stars: z.number().int().min(1, "Choose a star rating.").max(5),
  text: z.string().max(LIMITS.review.text).optional(),
});
type ReviewForm = z.infer<typeof reviewSchema>;

function WriteReviewModal({ listingId, listingName, onClose }: { listingId: string; listingName: string; onClose: () => void }) {
  const qc = useQueryClient();
  const { register, handleSubmit, setValue, watch, formState } = useForm<ReviewForm>({ resolver: zodResolver(reviewSchema), defaultValues: { stars: 0, text: "" } });
  const stars = watch("stars");
  const text = watch("text") ?? "";
  const photos = useImageAttachments(LIMITS.review.photos);
  // RV 13.14: never queued offline. The review enters "Checking" when the content filter holds it.
  const submit = useMutation({
    mutationFn: (v: ReviewForm) => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return Promise.reject(new Error("You need internet to post a review."));
      // NO BACKEND YET: upload endpoint. Picked photos cannot be turned into URLs, so they are not sent (the toast says so).
      return reviewService.create({ target: "BUSINESS", targetId: listingId, stars: v.stars, text: v.text ?? "", files: photos.items.map((i) => i.file) });
    },
  });

  return (
    <Modal
      open
      onClose={onClose}
      title={`Review ${listingName}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            loading={submit.isPending}
            disabled={submit.isPending}
            onClick={handleSubmit((v) => submit.mutate(v, {
              onSuccess: (r) => {
                toast.success("Review sent", r.review.state === "CHECKING" ? "Checking…" : "Thank you for your review.");
                if (r.photosDropped) toast.info(reviewService.NO_UPLOAD);
                void qc.invalidateQueries({ queryKey: ["reviews", listingId] });
                void qc.invalidateQueries({ queryKey: ["my-reviews"] });
                onClose();
              },
              onError: (e) => toast.error(errorMessage(e)),
            }))}
          >
            Post review
          </Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
        <fieldset>
          <legend className="text-label">Your rating <span className="text-brand-600">*</span></legend>
          <div className="mt-2 flex gap-1" role="radiogroup">
            {[1, 2, 3, 4, 5].map((s) => (
              <button key={s} type="button" role="radio" aria-checked={stars === s} aria-label={`${s} star${s > 1 ? "s" : ""}`} onClick={() => setValue("stars", s, { shouldValidate: true })} className="rounded-lg p-1 hover:bg-brand-50">
                <Star className={cn("h-7 w-7", s <= stars ? "fill-brand-500 text-brand-500" : "text-slate-300")} />
              </button>
            ))}
          </div>
          {formState.errors.stars && <p role="alert" className="mt-1 text-xs font-medium text-danger">{formState.errors.stars.message}</p>}
        </fieldset>
        <Field label="Your review" htmlFor="review-text" count={{ value: text.length, max: LIMITS.review.text }}>
          <Textarea id="review-text" rows={5} maxLength={LIMITS.review.text} {...register("text")} />
        </Field>
        <div className="space-y-2">
          <p className="text-label">Photos <span className="font-normal text-muted">(optional, up to {LIMITS.review.photos})</span></p>
          <div className="flex flex-wrap items-center gap-3">
            <AttachButton onPick={photos.add} disabled={photos.full} label="Add photos" />
            <AttachmentStrip items={photos.items} onRemove={photos.remove} />
          </div>
          {photos.error && <p role="alert" className="text-xs font-medium text-danger">{photos.error}</p>}
          {photos.items.length > 0 && <p className="text-caption">Photo upload is coming soon. Your review will be posted without these photos.</p>}
        </div>
        {/* BL 4C.16 / 4A.8.6: both lines, before submit. */}
        <p className="text-caption">Your review will be public with your name.</p>
        <p className="text-caption">Your review stays if you delete your account. Your name is removed.</p>
      </form>
    </Modal>
  );
}
