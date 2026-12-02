"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Card, CardBody, CardSkeleton, EmptyState, ErrorState, Field, Modal, Textarea, toast } from "@/components/ui";
import { chatService } from "@/services/chat.service";
import { usePostGuard } from "@/features/account/use-post-guard";
import { PageHeader } from "@/components/layout/page-header";
import { LIMITS } from "@/constants/limits";
import { errorMessage } from "@/lib/api-client";
import { listingService } from "@/services/listing.service";
import { formatDate } from "@/lib/format";
import type { Review } from "@/types/engagement";
import type { OwnerListing } from "@/services/business.service";
import { ReviewReportModal } from "@/features/listing/reviews-section";
import { useMyListing, useOwnerReviews, useReplyToReview } from "../hooks/use-business";

const replySchema = z.object({ text: z.string().trim().min(1, "Write your reply.").max(LIMITS.review.reply) });

function Breakdown({ rating }: { rating: OwnerListing["rating"] }) {
  const total = rating.count || 1;
  return (
    <Card>
      <CardBody className="flex flex-wrap items-center gap-8">
        <div>
          <p className="text-4xl font-semibold">{rating.count ? rating.average.toFixed(1) : "—"}</p>
          <p className="text-meta">{rating.count ? `${rating.count} reviews` : "No reviews yet"}</p>
        </div>
        <ul className="min-w-56 flex-1 space-y-1">
          {([5, 4, 3, 2, 1] as const).map((s) => (
            <li key={s} className="flex items-center gap-2 text-sm">
              <span className="w-4 tabular-nums">{s}</span><Star className="h-3.5 w-3.5 fill-brand-500 text-brand-500" aria-hidden />
              <span className="h-2 flex-1 rounded-full bg-navy-50"><span className="block h-full rounded-full bg-brand-500" style={{ width: `${(rating.breakdown[s] / total) * 100}%` }} /></span>
              <span className="w-8 text-right text-muted tabular-nums">{rating.breakdown[s]}</span>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

/** BL 4C.10–4C.12: one reply per review, free on every plan, editable; every edit is re-checked. */
function ReplyComposer({ review }: { review: Review }) {
  const [open, setOpen] = useState(false);
  const reply = useReplyToReview();
  const { register, handleSubmit, watch, formState: { errors } } = useForm<{ text: string }>({ resolver: zodResolver(replySchema), defaultValues: { text: review.reply?.text ?? "" } });
  if (!open && review.reply)
    return (
      <div className="rounded-xl bg-navy-50 p-3 text-sm">
        <div className="flex items-center justify-between gap-2"><p className="font-medium">Your reply · {formatDate(review.reply.at)}{review.reply.edited && " · Edited"}</p><Button variant="ghost" size="sm" onClick={() => setOpen(true)}>Edit reply</Button></div>
        <p className="mt-1 whitespace-pre-line" dir="auto">{review.reply.text}</p>
      </div>
    );
  if (!open) return <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Reply</Button>;
  return (
    <form onSubmit={handleSubmit((v) => reply.mutate({ reviewId: review.id, text: v.text }, { onSuccess: () => setOpen(false) }))} className="space-y-2" noValidate>
      <Field label="Your public reply" htmlFor={`r-${review.id}`} hint="One reply per review." error={errors.text?.message} count={{ value: watch("text").length, max: LIMITS.review.reply }}>
        <Textarea id={`r-${review.id}`} rows={3} maxLength={LIMITS.review.reply} invalid={!!errors.text} {...register("text")} />
      </Field>
      <div className="flex gap-2"><Button type="submit" size="sm" loading={reply.isPending}>Post reply</Button><Button size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  );
}

/** CH 2.4: one private message to the reviewer, beside Reply. Chat owns the rules; this only starts it. */
function MessagePrivately({ review, listingId, listingName }: { review: Review; listingId: string; listingName: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const router = useRouter();
  const qc = useQueryClient();
  const { guard } = usePostGuard();
  const send = useMutation({
    mutationFn: () => chatService.startReviewChat({ listingId, listingName, review, text: text.trim() }),
    onSuccess: (t) => { void qc.invalidateQueries({ queryKey: ["messageable"] }); void qc.invalidateQueries({ queryKey: ["chats"] }); setOpen(false); router.push(`/account/messages?thread=${t.id}`); },
    onError: (e) => toast.error("Couldn't send", errorMessage(e)),
  });
  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>Message privately</Button>
      <Modal open={open} onClose={() => setOpen(false)} title={`Message ${review.authorName} privately`} description="You can send one message. You can write again when they reply." footer={<><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><Button loading={send.isPending} disabled={!text.trim()} onClick={() => guard(() => send.mutate())}>Send</Button></>}>
        <Field label="Your message" htmlFor={`pm-${review.id}`} count={{ value: text.length, max: LIMITS.chat.text }}>
          <Textarea id={`pm-${review.id}`} rows={4} maxLength={LIMITS.chat.text} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <p className="mt-2 text-caption">Don&apos;t ask them to change or remove the review, and don&apos;t offer anything for it.</p>
      </Modal>
    </>
  );
}

export function ReviewsView() {
  const listing = useMyListing();
  const q = useOwnerReviews();
  const [reportId, setReportId] = useState<string | null>(null);
  const listingLive = listing.data?.state === "LIVE";
  const messageable = useQuery({
    queryKey: ["messageable", listing.data?.id, q.data?.map((r) => r.id).join(",")],
    queryFn: () => chatService.reviewersMessageable(listing.data!.id, listingLive, q.data!),
    enabled: !!listing.data && !!q.data,
  });
  const total = q.data?.length ?? 0;
  const replied = q.data?.filter((r) => r.reply).length ?? 0;
  return (
    <>
      <PageHeader title="Reviews" description="Reply once to each review; you can edit your reply. Replies are public and free on every plan." />
      <div className="space-y-4">
        {listing.data && <Breakdown rating={listing.data.rating} />}
        {total > 0 && <p className="text-meta">Reply rate {Math.round((replied / total) * 100)}% · {total - replied} unanswered {total - replied === 1 ? "review" : "reviews"}</p>}
        {q.isPending ? <CardSkeleton lines={4} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.length === 0 ? <EmptyState icon={<Star className="h-6 w-6" />} title="No reviews yet" /> : (
          q.data.map((r) => (
            <Card key={r.id}>
              <CardBody className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium">{r.authorName} <span className="ml-1 text-brand-600" aria-label={`${r.stars} stars`}>{"★".repeat(r.stars)}<span className="text-slate-300">{"★".repeat(5 - r.stars)}</span></span></p>
                  <span className="text-caption">{formatDate(r.createdAt)}{r.edited && " · Edited"} · Helpful {r.helpfulCount}</span>
                </div>
                {r.text && <p className="text-body" dir="auto">{r.text}</p>}
                <div className="flex flex-wrap items-start gap-2">
                  <ReplyComposer review={r} />
                  {listing.data && messageable.data?.[r.id] && <MessagePrivately review={r} listingId={listing.data.id} listingName={listing.data.name} />}
                </div>
                {/* BL 4C.13: a business never deletes a review; its route is to report it. */}
                <Button variant="ghost" size="sm" onClick={() => setReportId(r.id)}>Report review</Button>
              </CardBody>
            </Card>
          ))
        )}
      </div>
      {reportId && <ReviewReportModal reviewId={reportId} onClose={() => setReportId(null)} />}
    </>
  );
}
