"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Send } from "lucide-react";
import { AttachButton, AttachmentStrip, Button, Textarea, toast, useImageAttachments } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import { LIMITS } from "@/constants/limits";
import { chatService } from "@/services/chat.service";
import type { ChatThread } from "@/types/engagement";

/** First message to a business: opens the chat (one per account and business) the moment it is sent. */
export function NewChat({ businessId, businessName, onStarted, onCancel }: { businessId: string; businessName: string; onStarted: (t: ChatThread) => void; onCancel: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const photos = useImageAttachments(1, LIMITS.chat.imageBytes);
  const start = useMutation({
    mutationFn: () => chatService.startChat({ businessId, businessName, text, file: photos.files[0] }),
    onSuccess: (t) => { qc.invalidateQueries({ queryKey: ["chats"] }); onStarted(t); },
    onError: (e) => toast.error("Couldn't send", errorMessage(e)),
  });
  return (
    <form className="flex h-full flex-col justify-center gap-3 p-6" onSubmit={(e) => { e.preventDefault(); if (text.trim() || photos.files.length) start.mutate(); }}>
      <h2 className="text-section-title">Message {businessName}</h2>
      <p className="text-meta">Chat is free and private. Say what you need and the business will reply here.</p>
      <Textarea rows={4} maxLength={LIMITS.chat.text} value={text} onChange={(e) => setText(e.target.value)} aria-label="Your message" placeholder="Hello, I would like to ask about..." />
      <AttachmentStrip items={photos.items} onRemove={photos.remove} />
      {photos.error && <p role="alert" className="text-sm text-red-700">{photos.error}</p>}
      <div className="flex items-center justify-end gap-2">
        <AttachButton multiple={false} onPick={(f) => photos.add(f)} disabled={photos.full || start.isPending} label="Attach a photo" />
        <span className="flex-1" />
        <Button type="button" variant="outline" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={start.isPending} disabled={!text.trim() && photos.files.length === 0}><Send className="h-4 w-4" /> Send</Button>
      </div>
    </form>
  );
}
