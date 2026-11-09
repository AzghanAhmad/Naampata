"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { MessageSquare } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/ui";
import { ThreadList, type ThreadFilter } from "@/features/chat/thread-list";
import { Conversation } from "@/features/chat/conversation";
import { chatService } from "@/services/chat.service";
import { cn } from "@/lib/cn";

export default function MessagesPage() {
  return <Suspense><Messages /></Suspense>;
}

function Messages() {
  const [filter, setFilter] = useState<ThreadFilter>("all");
  const [activeId, setActiveId] = useState<string | undefined>(useSearchParams().get("thread") ?? undefined);
  const threads = useQuery({ queryKey: ["chats", filter], queryFn: () => chatService.threads(filter) });
  const active = threads.data?.find((t) => t.id === activeId);

  return (
    <>
      <PageHeader title="Messages" description="Chats between you and businesses. Chat is free and private." />
      <div className="grid h-[calc(100dvh-14rem)] min-h-[480px] overflow-hidden rounded-2xl border border-line bg-surface shadow-card md:grid-cols-[320px_1fr]">
        <div className={cn("border-line md:border-r", active && "hidden md:block")}>
          <ThreadList filter={filter} onFilter={(f) => { setFilter(f); setActiveId(undefined); }} activeId={activeId} onSelect={setActiveId} />
        </div>
        <div className={cn("min-w-0", !active && "hidden md:block")}>
          {active ? (
            <Conversation key={active.id} thread={active} onBack={() => setActiveId(undefined)} />
          ) : (
            <EmptyState className="h-full" icon={<MessageSquare className="h-6 w-6" />} title="Choose a chat" description="Pick a conversation from the list to read and reply." />
          )}
        </div>
      </div>
    </>
  );
}
