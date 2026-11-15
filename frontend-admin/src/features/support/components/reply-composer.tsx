"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Send } from "lucide-react";
import { AttachButton, AttachmentStrip, Button, ConfirmDialog, Field, Textarea, useImageAttachments } from "@/components/ui";
import { TICKET_REPLY_MAX } from "@/constants/reasons";
import { useReply } from "../hooks/use-support";

const replySchema = z.object({ body: z.string().trim().min(1, "Write a reply").max(TICKET_REPLY_MAX) });
type ReplyForm = z.infer<typeof replySchema>;

export function ReplyComposer({ ticketId, ticketNumber, disabled }: { ticketId: string; ticketNumber: string; disabled?: boolean }) {
  const [pendingBody, setPendingBody] = useState<string | null>(null);
  const photos = useImageAttachments(5);
  const { register, handleSubmit, watch, reset, formState } = useForm<ReplyForm>({ resolver: zodResolver(replySchema), defaultValues: { body: "" } });
  const reply = useReply(ticketId, () => {
    setPendingBody(null);
    reset({ body: "" });
    photos.clear();
  });
  const body = watch("body");

  return (
    <form onSubmit={handleSubmit((v) => setPendingBody(v.body))} className="space-y-3" noValidate>
      <Field label="Reply" htmlFor="reply" count={{ value: body.length, max: TICKET_REPLY_MAX }} error={formState.errors.body?.message} hint="Sent as email from a no-reply address. The text is saved on the ticket.">
        <Textarea id="reply" rows={6} maxLength={TICKET_REPLY_MAX} disabled={disabled} invalid={!!formState.errors.body} {...register("body")} />
      </Field>
      <AttachmentStrip items={photos.items} onRemove={photos.remove} />
      {photos.error && <p role="alert" className="text-xs font-medium text-danger">{photos.error}</p>}
      <div className="flex items-center gap-2">
        <AttachButton onPick={photos.add} disabled={disabled || photos.full} />
        <Button type="submit" variant="primary" disabled={disabled}>
          <Send className="h-4 w-4" aria-hidden /> Send reply
        </Button>
        <span className="text-caption">Up to 5 photos. JPG, PNG or WebP.</span>
      </div>
      <ConfirmDialog
        open={pendingBody !== null}
        onClose={() => setPendingBody(null)}
        onConfirm={() => pendingBody && reply.mutate({ body: pendingBody, files: photos.files })}
        loading={reply.isPending}
        title="Send this reply?"
        description={`The person receives it by email with “${ticketNumber}” in the subject. It cannot be unsent.`}
        confirmLabel="Send"
      />
    </form>
  );
}
