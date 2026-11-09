"use client";

import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { ButtonLink, Card, CardSkeleton, EmptyState, ErrorState } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import { formatRelative } from "@/lib/format";
import { useListingThreads } from "../hooks/use-business";

/** Chats live in Messages; this list only links through to the listing's threads. */
export function InboxView() {
  const q = useListingThreads();
  return (
    <>
      <PageHeader title="Inbox" description="Customer chats with your listing." actions={<ButtonLink href="/account/messages" variant="outline">Open Messages</ButtonLink>} />
      {q.isPending ? <CardSkeleton lines={4} /> : q.isError ? <ErrorState onRetry={() => q.refetch()} /> : q.data.length === 0 ? (
        <EmptyState icon={<MessageSquare className="h-6 w-6" />} title="No chats yet" description="When customers message your listing, chats appear here." />
      ) : (
        <Card className="divide-y divide-line">
          {q.data.map((t) => (
            <Link key={t.id} href={`/account/messages?thread=${t.id}`} className="flex items-center justify-between gap-3 px-5 py-4 hover:bg-canvas">
              <div className="min-w-0">
                <p className="font-medium">{t.counterpartName}</p>
                <p className="truncate text-meta">{t.lastMessage}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-caption">{formatRelative(t.lastMessageAt)}</p>
                {t.unread > 0 && <span className="mt-1 inline-block rounded-full bg-brand-500 px-1.5 text-xs font-semibold text-white">{t.unread}</span>}
              </div>
            </Link>
          ))}
        </Card>
      )}
    </>
  );
}
