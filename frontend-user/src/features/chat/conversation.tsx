"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, ArchiveRestore, ArrowLeft, Ban, Check, CheckCheck, Flag, ImageOff, Send, ShieldAlert } from "lucide-react";
import { Button, ConfirmDialog, ErrorState, Modal, Skeleton, Textarea, toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import { chatService } from "@/services/chat.service";
import { LIMITS } from "@/constants/limits";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { ChatThread } from "@/types/engagement";

export function Conversation({ thread, onBack }: { thread: ChatThread; onBack: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const [safetyOpen, setSafetyOpen] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const [wait, setWait] = useState(0);
  const acked = useQuery({ queryKey: ["chat-safety"], queryFn: chatService.safetyAcknowledged });
  const ack = useMutation({ mutationFn: chatService.acknowledgeSafety, onSuccess: () => qc.setQueryData(["chat-safety"], true) });
  const block = useMutation({ mutationFn: () => chatService.block(thread.id), onSuccess: () => { qc.invalidateQueries({ queryKey: ["chats"] }); setBlocking(false); onBack(); } });
  const report = useMutation({ mutationFn: () => chatService.report(thread.id), onSuccess: () => toast.success("Thanks. A moderator will review this chat."), onError: (e) => toast.info(errorMessage(e)) });
  const messages = useQuery({ queryKey: ["chat", thread.id], queryFn: () => chatService.messages(thread.id) });
  const send = useMutation({
    mutationFn: (t: string) => chatService.send(thread.id, t),
    onSuccess: () => { setText(""); qc.invalidateQueries({ queryKey: ["chat", thread.id] }); qc.invalidateQueries({ queryKey: ["chats"] }); },
    // CH 4.2 / 6.2: the text stays in the box on every failure; nothing is queued.
    onError: (e) => { const m = errorMessage(e); toast.error(m); if (m.startsWith("Please wait")) setWait(60); },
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

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.data]);

  const readOnly = thread.state === "READ_ONLY";
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-line px-4 py-3">
        <button type="button" onClick={onBack} className="rounded-lg p-1 hover:bg-navy-50 md:hidden" aria-label="Back to chats"><ArrowLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{thread.counterpartName}</p>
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
        {thread.posterMasked && <p className="text-center text-caption">You&apos;re shown as &apos;A user in {thread.posterLocation}&apos;. If you reply, {thread.listingName} will see your name.</p>}
        {messages.isLoading ? (
          <><Skeleton className="h-12 w-2/3" /><Skeleton className="ml-auto h-12 w-1/2" /></>
        ) : messages.isError ? (
          <ErrorState onRetry={() => messages.refetch()} />
        ) : (
          messages.data?.map((m) => (
            <div key={m.id} className={cn("flex", m.fromMe ? "justify-end" : "justify-start")}>
              <div className={cn("max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-card", m.fromMe ? "rounded-br-md bg-navy-900 text-white" : "rounded-bl-md bg-surface text-ink")}>
                <p className="whitespace-pre-line">{m.text}</p>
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
      ) : (
        <form
          className="flex items-end gap-2 border-t border-line p-3"
          onSubmit={(e) => { e.preventDefault(); if (text.trim()) send.mutate(text.trim()); }}
        >
          <Textarea
            aria-label="Message"
            rows={1}
            maxLength={LIMITS.chat.text}
            placeholder="Write a message"
            className="max-h-32 min-h-10 resize-none"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (text.trim()) send.mutate(text.trim()); } }}
          />
          <Button type="submit" size="icon" loading={send.isPending} disabled={!text.trim() || wait > 0} aria-label="Send">
            {!send.isPending && <Send className="h-4 w-4" />}
          </Button>
        </form>
      )}
      {!readOnly && (
        <p className="flex items-center gap-1.5 px-4 pb-2 text-caption">{wait > 0 ? `Please wait ${wait} seconds.` : <><ImageOff className="h-3.5 w-3.5" /> Photos can&apos;t be sent right now. You can still send text.</>}</p>
      )}
      {/* TODO(spec): image button (1–5 per message) stays off until an approved upload-time scanner exists (CH 8.1). Heartbeat, typing and delivered ticks need the realtime API (CH 6.8). */}
      <Modal open={safetyOpen || (acked.data === false && !readOnly)} onClose={() => (acked.data === false ? undefined : setSafetyOpen(false))} title="Stay safe" footer={<Button loading={ack.isPending} onClick={() => { if (acked.data === false) ack.mutate(); setSafetyOpen(false); }}>I understand</Button>}>
        <p className="text-body">NAAMPATA is a directory. Deals, prices and payments are between you and the business. Please be careful with money and report anything suspicious.</p>
      </Modal>
      <ConfirmDialog open={blocking} onClose={() => setBlocking(false)} title="Block this chat?" description="You will both be able to read this chat but neither of you can send." confirmLabel="Block" tone="danger" loading={block.isPending} onConfirm={() => block.mutate()} />
    </div>
  );
}
