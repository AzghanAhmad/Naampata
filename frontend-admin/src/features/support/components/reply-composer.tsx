"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Send } from "lucide-react";
import { Button, ConfirmDialog, Field, Textarea } from "@/components/ui";
import { TICKET_REPLY_MAX } from "@/constants/reasons";
import { useReply } from "../hooks/use-support";

const MAX_IMAGES = 5;
const IMAGE_LINK = /^https:\/\/\S+\.(jpe?g|png|webp|gif)(\?\S*)?$/i;

const replySchema = z.object({
  body: z.string().trim().min(1, "Write a reply").max(TICKET_REPLY_MAX),
  images: z.string().refine((v) => {
    const lines = v.split("\n").map((l) => l.trim()).filter(Boolean);
    return lines.length <= MAX_IMAGES && lines.every((l) => IMAGE_LINK.test(l));
  }, `Up to ${MAX_IMAGES} https links to jpg, png, webp or gif images, one per line`),
});
type ReplyForm = z.infer<typeof replySchema>;

const toLinks = (v: string) => v.split("\n").map((l) => l.trim()).filter(Boolean);

export function ReplyComposer({ ticketId, ticketNumber, disabled }: { ticketId: string; ticketNumber: string; disabled?: boolean }) {
  const [pending, setPending] = useState<ReplyForm | null>(null);
  const { register, handleSubmit, watch, reset, formState } = useForm<ReplyForm>({ resolver: zodResolver(replySchema), defaultValues: { body: "", images: "" } });
  const reply = useReply(ticketId, () => {
    setPending(null);
    reset({ body: "", images: "" });
  });
  const body = watch("body");

  return (
    <form onSubmit={handleSubmit((v) => setPending(v))} className="space-y-3" noValidate>
      <Field label="Reply" htmlFor="reply" count={{ value: body.length, max: TICKET_REPLY_MAX }} error={formState.errors.body?.message} hint="Sent as email from a no-reply address. The text is saved on the ticket.">
        <Textarea id="reply" rows={6} maxLength={TICKET_REPLY_MAX} disabled={disabled} invalid={!!formState.errors.body} {...register("body")} />
      </Field>
      <Field label="Image links (optional)" htmlFor="reply-images" error={formState.errors.images?.message} hint="The API takes links, not uploads. One https link per line, up to 5.">
        <Textarea id="reply-images" rows={2} disabled={disabled} invalid={!!formState.errors.images} {...register("images")} />
      </Field>
      <div className="flex items-center gap-2">
        <Button type="submit" variant="primary" disabled={disabled}>
          <Send className="h-4 w-4" aria-hidden /> Send reply
        </Button>
      </div>
      <ConfirmDialog
        open={pending !== null}
        onClose={() => setPending(null)}
        onConfirm={() => pending && reply.mutate({ body: pending.body, imageUrls: toLinks(pending.images) })}
        loading={reply.isPending}
        title="Send this reply?"
        description={`The person receives it by email with “${ticketNumber}” in the subject. It cannot be unsent.`}
        confirmLabel="Send"
      />
    </form>
  );
}
