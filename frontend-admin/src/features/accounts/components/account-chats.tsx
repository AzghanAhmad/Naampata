"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { MessagesSquare } from "lucide-react";
import { Button, Card, CardHeader, Modal, toast } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { useReasonLists } from "@/hooks/use-reason-lists";
import { accountsService } from "@/services/accounts.service";
import { errorMessage } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import type { AccountDetail, ChatSummary } from "@/types/account";


/** Opening a chat needs a reason and is logged (CH 11.4, AP 3.6). */
export function AccountChats({ account }: { account: AccountDetail }) {
  const reasonsFor = useReasonLists();
  const [target, setTarget] = useState<ChatSummary | null>(null);
  const [messages, setMessages] = useState<{ chat: ChatSummary; rows: { at: string; from: string; text: string }[] } | null>(null);
  const open = useMutation({
    mutationFn: ({ chat, reason }: { chat: ChatSummary; reason: string }) => accountsService.openChat(account.id, chat.id, reason),
    onSuccess: (data, v) => {
      setTarget(null);
      setMessages({ chat: v.chat, rows: data.messages });
    },
    onError: (e) => toast.error("Chat not opened", errorMessage(e)),
  });

  return (
    <Card>
      <CardHeader title="Chats" description="Opening a chat requires a reason and writes an audit row." />
      <ul className="divide-y divide-line">
        {account.chats.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
            <span className="flex items-center gap-2">
              <MessagesSquare className="h-4 w-4 text-muted" aria-hidden />
              With {c.withName} · {c.messageCount} messages
              <span className="text-caption">· last {formatDateTime(c.lastMessageAt)}</span>
            </span>
            <Button size="sm" variant="outline" onClick={() => setTarget(c)}>Open chat</Button>
          </li>
        ))}
      </ul>
      {target && (
        <ReasonDialog
          open
          onClose={() => setTarget(null)}
          title={`Open chat with ${target.withName}`}
          description="This open is logged with your reason."
          reasons={reasonsFor("chat_open")}
          confirmLabel="Open chat"
          pending={open.isPending}
          onConfirm={(v) => open.mutate({ chat: target, reason: v.reason })}
        />
      )}
      <Modal open={Boolean(messages)} onClose={() => setMessages(null)} title={messages ? `Chat with ${messages.chat.withName}` : ""} description="Read-only. This access was logged." size="lg">
        <ol className="space-y-3">
          {messages?.rows.map((m, i) => (
            <li key={i} className="rounded-xl bg-canvas px-4 py-2.5 text-sm">
              <p className="text-caption">{m.from} · {formatDateTime(m.at)}</p>
              <p className="mt-0.5">{m.text}</p>
            </li>
          ))}
        </ol>
      </Modal>
    </Card>
  );
}
