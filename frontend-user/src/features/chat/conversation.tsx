"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, ArrowLeft, Ban, Check, CheckCheck, Flag, ImageIcon, Send, ShieldAlert } from "lucide-react";
import { AttachButton, AttachmentStrip, Button, ConfirmDialog, ErrorState, Modal, Skeleton, Textarea, toast, useImageAttachments } from "@/components/ui";
import Link from "next/link";
import { errorMessage } from "@/lib/api-client";
import { usePostGuard } from "@/features/account/use-post-guard";
import { copyFiles } from "@/features/account/safety-agreement";
import { useMocks } from "@/config/env";
import { chatService } from "@/services/chat.service";
import { LIMITS } from "@/constants/limits";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { ChatThread } from "@/types/engagement";

export function Conversation({ thread, onBack }: { thread: ChatThread; onBack: () => void }) {
  const qc = useQueryClient();
  const { guard } = usePostGuard();
  const [text, setText] = useState("");
  const maxPhotos = useMocks ? LIMITS.chat.images : LIMITS.chat.liveImages;
  const photos = useImageAttachments(maxPhotos, LIMITS.chat.imageBytes);
  const [failed, setFailed] = useState(false);
  const [viewer, setViewer] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [wait, setWait] = useState(0);
  const acked = useQuery({ queryKey: ["chat-safety"], queryFn: chatService.safetyAcknowledged });
  const ack = useMutation({ mutationFn: chatService.acknowledgeSafety, onSuccess: () => qc.setQueryData(["chat-safety"], true) });
  const block = useMutation({ mutationFn: () => chatService.block(thread.id), onSuccess: () => { qc.invalidateQueries({ queryKey: ["chats"] }); setBlocking(false); onBack(); } });
  const report = useMutation({ mutationFn: () => chatService.report(thread.id), onSuccess: () => toast.success("Thanks. A moderator will review this chat."), onError: (e) => toast.info(errorMessage(e)) });
  const messages = useQuery({ queryKey: ["chat", thread.id], queryFn: () => chatService.messages(thread.id), refetchInterval: 5000 });
  const send = useMutation({
    mutationFn: (v: { text: string; files: File[] }) => chatService.send(thread.id, v.text, v.files),
    onSuccess: () => { setFailed(false); setText(""); photos.clear(); qc.invalidateQueries({ queryKey: ["chat", thread.id] }); qc.invalidateQueries({ queryKey: ["chats"] }); },
    // CH 4.2 / 6.2: the text stays in the box on every failure; nothing is queued.
    onError: (e) => { const m = errorMessage(e); setFailed(true); toast.error("Message not sent", m); if (m.startsWith("Please wait")) setWait(60); },
  });
  const archive = useMutation({
    mutationFn: () => chatService.setArchived(thread.id, !thread.archived),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["chats"] }); toast.success(thread.archived ? "Moved back to chats" : "Chat archived"); onBack(); },
  });

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  // Opening a chat marks it read on the server: refresh the lists so the unread badges clear.
  const loadedAt = messages.dataUpdatedAt;
  useEffect(() => {
    if (loadedAt) qc.invalidateQueries({ queryKey: ["chats"] });
  }, [loadedAt, qc]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.data]);

  const submit = () => {
    if (!text.trim() && photos.files.length === 0) return;
    // AL 3.13.4: text-only chat never needs the agreement; photos do. Report and Block below stay unguarded (W33).
    guard(() => send.mutate({ text: text.trim(), files: photos.files }), { agreement: photos.files.length > 0 });
  };

  const readOnly = thread.state === "READ_ONLY";
  const outreach = thread.reviewOutreach;
  // CH 2.4.2: the listing's box stays locked until the reviewer replies.
  const locked = outreach?.side === "LISTING" && !outreach.replied;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <button type="button" onClick={onBack} className="rounded-lg p-1 hover:bg-navy-50 md:hidden" aria-label="Back to chats"><ArrowLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {thread.counterpartName}
            {thread.counterpartListing && <> · <Link href={thread.counterpartListing.href} className="text-brand-600 hover:underline">{thread.counterpartListing.name}</Link></>}
          </p>
          <p className="flex items-center gap-1.5 text-caption"><span className={cn("h-2 w-2 rounded-full", thread.online ? "bg-green-500" : "bg-slate-300")} aria-hidden />{thread.online ? "Online" : "Offline"}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={() => report.mutate()} loading={report.isPending}><Flag className="h-4 w-4" /><span className="hidden sm:inline">Report</span></Button>
        <Button variant="ghost" size="sm" onClick={() => setBlocking(true)}><Ban className="h-4 w-4" /><span className="hidden sm:inline">Block</span></Button>
        <Button variant="ghost" size="sm" onClick={() => archive.mutate()} loading={archive.isPending}>
          {thread.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
          <span className="hidden sm:inline">{thread.archived ? "Unarchive" : "Archive"}</span>
        </Button>
      </div>
      {/* Fixed safety strip (CH). */}
      <button type="button" onClick={() => setSafetyOpen(true)} className="flex w-full items-center gap-2 bg-amber-50 px-4 py-2 text-left text-xs text-amber-900"><ShieldAlert className="h-3.5 w-3.5" /> NAAMPATA is not part of this deal. Stay safe.</button>
      {thread.request && (
        <div className="border-b border-line bg-surface px-4 py-2 text-sm">
          {thread.request.state === "UNAVAILABLE" ? <span className="text-muted">Request no longer available</span> : <><span className="font-medium">{thread.request.title}</span> <span className="text-caption">· {thread.request.state === "LIVE" ? "Live" : thread.request.state === "CLOSED" ? "Solved" : thread.request.state === "EXPIRED" ? "Expired" : "Ended"}</span></>}
        </div>
      )}
      <div className="flex-1 space-y-3 overflow-y-auto bg-canvas px-4 py-4" aria-live="polite">
        {/* CH 4.5 / RQ 6.5.2: system lines belong to neither side. */}
        {outreach?.side === "REVIEWER" && !outreach.replied && <p className="text-center text-caption">{outreach.listingName} sent you one message about your review. They can&apos;t write again unless you reply.</p>}
        {thread.posterMasked && <p className="text-center text-caption">You&apos;re shown as &apos;A user in {thread.posterLocation}&apos;. If you reply, {thread.listingName} will see your name.</p>}
        {messages.isLoading ? (
          <><Skeleton className="h-12 w-2/3" /><Skeleton className="ml-auto h-12 w-1/2" /></>
        ) : messages.isError ? (
          <ErrorState onRetry={() => messages.refetch()} />
        ) : (
          messages.data?.map((m) => (
            <div key={m.id} className={cn("flex", m.fromMe ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-card", m.fromMe ? "rounded-br-md bg-navy-900 text-white" : "rounded-bl-md bg-surface text-ink")}>
                {m.images.length > 0 && (
                  <div className={cn("mb-1.5 grid gap-1.5", m.images.length === 1 ? "grid-cols-1" : "grid-cols-2")}>
                    {m.images.map((src, i) => (
                      <button key={src} type="button" onClick={() => setViewer(src)} className="block aspect-[4/3] w-full max-w-64 overflow-hidden rounded-xl bg-navy-50" aria-label={`Open photo ${i + 1} larger`}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="Photo sent in chat" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
                {m.text && <p className="whitespace-pre-line">{m.text}</p>}
                <p className={cn("mt-1 flex items-center justify-end gap-1 text-[11px]", m.fromMe ? "text-slate-300" : "text-muted")}>
                  {formatDateTime(m.sentAt)}
                  {m.fromMe && (m.status === "DELIVERED" ? <CheckCheck className="h-3 w-3" aria-label="Delivered" /> : <Check className="h-3 w-3" aria-label="Sent" />)}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
      {readOnly ? (
        <p className="border-t border-line px-4 py-4 text-center text-meta">This chat is read-only.</p> /* CH 6.6: the same line for every cause, so a block is never revealed. */
      ) : locked ? (
        <p className="border-t border-line px-4 py-4 text-center text-meta">You can write again when {outreach!.displayName} replies.</p>
      ) : (
        <form
          className="space-y-2 border-t border-line p-3"
          onSubmit={(e) => { e.preventDefault(); submit(); }}
        >
          <AttachmentStrip items={photos.items} onRemove={photos.remove} />
          {failed && !send.isPending && (
            <p role="alert" className="flex items-center gap-2 text-sm text-red-700">
              Your message wasn&apos;t sent.
              <button type="button" onClick={submit} className="font-semibold underline">Retry</button>
            </p>
          )}
          <div className="flex items-end gap-2">
          <AttachButton multiple={maxPhotos > 1} onPick={(f) => { const kept = copyFiles(f); guard(() => photos.add(kept)); }} disabled={photos.full || wait > 0 || locked} />
          <Textarea
            aria-label="Message"
            rows={1}
            maxLength={LIMITS.chat.text}
            placeholder="Write a message"
            className="max-h-32 min-h-10 resize-none"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
          />
          <Button type="submit" size="icon" loading={send.isPending} disabled={(!text.trim() && photos.files.length === 0) || wait > 0} aria-label="Send">
            {!send.isPending && <Send className="h-4 w-4" />}
          </Button>
          </div>
        </form>
      )}
      {!readOnly && !locked && (
        <p className="flex items-center gap-1.5 px-4 pb-2 text-caption">{wait > 0 ? `Please wait ${wait} seconds.` : <><ImageIcon className="h-3.5 w-3.5" /> {photos.error ?? `${maxPhotos === 1 ? "One photo per message" : `Up to ${maxPhotos} photos per message`}. JPG, PNG or WebP, 5 MB max.`}</>}</p>
      )}
      {/* TODO(spec): image button (1–5 per message) stays off until an approved upload-time scanner exists (CH 8.1). Heartbeat, typing and delivered ticks need the realtime API (CH 6.8). */}
      <Modal open={safetyOpen || (acked.data === false && !readOnly)} onClose={() => (acked.data === false ? undefined : setSafetyOpen(false))} title="Stay safe" footer={<Button loading={ack.isPending} onClick={() => { if (acked.data === false) ack.mutate(); setSafetyOpen(false); }}>I understand</Button>}>
        <p className="text-body">NAAMPATA is a directory. Deals, prices and payments are between you and the business. Please be careful with money and report anything suspicious.</p>
      </Modal>
      <Modal open={!!viewer} onClose={() => setViewer(null)} title="Photo" size="lg">
        {viewer && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={viewer} alt="Photo sent in chat, full size" className="max-h-[70vh] w-full rounded-xl object-contain" />
            <a href={viewer} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm font-semibold text-brand-600 underline">Open in new tab</a>
          </>
        )}
      </Modal>
      <ConfirmDialog open={blocking} onClose={() => setBlocking(false)} title="Block this chat?" description="You will both be able to read this chat but neither of you can send." confirmLabel="Block" tone="danger" loading={block.isPending} onConfirm={() => block.mutate()} />
    </div>
  );
}
