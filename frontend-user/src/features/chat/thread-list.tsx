"use client";

import { useQuery } from "@tanstack/react-query";
import { EmptyState, ErrorState, Skeleton, Tabs } from "@/components/ui";
import { chatService } from "@/services/chat.service";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/cn";

export type ThreadFilter = "all" | "unread" | "archived";

export function ThreadList({ filter, onFilter, activeId, onSelect }: { filter: ThreadFilter; onFilter: (f: ThreadFilter) => void; activeId?: string; onSelect: (id: string) => void }) {
  const threads = useQuery({ queryKey: ["chats", filter], queryFn: () => chatService.threads(filter), refetchInterval: 10_000 });
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line px-3 pt-2">
        <Tabs items={[{ value: "all", label: "All" }, { value: "unread", label: "Unread" }, { value: "archived", label: "Archived" }]} value={filter} onChange={onFilter} className="border-0" />
      </div>
      <div className="flex-1 overflow-y-auto">
        {threads.isLoading ? (
          <div className="space-y-3 p-4">{[1, 2, 3].map((i) => <Skeleton key={i} className="h-14" />)}</div>
        ) : threads.isError ? (
          <ErrorState onRetry={() => threads.refetch()} />
        ) : !threads.data?.length ? (
          <EmptyState title="No chats yet" description={filter === "all" ? "Start a chat from any business page." : undefined} />
        ) : (
          <ul>
            {threads.data.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => onSelect(t.id)}
                  aria-current={activeId === t.id}
                  className={cn("flex w-full items-start gap-3 border-b border-line px-4 py-3 text-left transition-colors", activeId === t.id ? "bg-brand-50" : "hover:bg-canvas")}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-navy-900 text-sm font-semibold text-white">{t.counterpartName.charAt(0)}{t.online && <span className="sr-only"> online</span>}</span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className={cn("flex items-center gap-1.5 truncate text-sm", t.unread ? "font-semibold" : "font-medium")}>{t.counterpartName}{t.counterpartListing && ` · ${t.counterpartListing.name}`}{t.online && <span className="h-2 w-2 shrink-0 rounded-full bg-green-500" aria-hidden />}</span>
                      <span className="shrink-0 text-caption">{formatRelative(t.lastMessageAt)}</span>
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-caption">{t.lastMessage.length > 60 ? `${t.lastMessage.slice(0, 60)}…` : t.lastMessage}</span>
                      {t.unread > 0 && <span className="rounded-full bg-brand-500 px-1.5 text-xs font-semibold text-white">{t.unread}</span>}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
