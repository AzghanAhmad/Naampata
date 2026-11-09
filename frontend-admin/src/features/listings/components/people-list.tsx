"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { Button, Card, CardHeader } from "@/components/ui";
import { useCursor } from "@/hooks/use-cursor";
import { formatDate } from "@/lib/format";
import { listingsService } from "@/services/listings.service";
import { usePeopleList, type PeopleSource } from "../hooks/use-listings";

/**
 * AP 12.6.3: display name and date, newest first, 50 per page. Opening the list writes one audit
 * row; opening a person from it writes another. No search, no download, no export (BL 4A.3.7).
 */
export function PeopleList({ source, kind, count }: { source: PeopleSource; kind: "followers" | "saved"; count: number }) {
  const router = useRouter();
  const [opened, setOpened] = useState(false);
  const [opening, setOpening] = useState<string | null>(null);
  const paging = useCursor();
  const query = usePeopleList(source, kind, paging.cursor, opened);
  const title = kind === "followers" ? "Followers" : "Saved by";

  async function openPerson(accountId: string) {
    setOpening(accountId);
    try {
      await listingsService.openPersonFromList(`${source.type} ${source.id}`, kind, accountId);
      router.push(`/accounts/${accountId}`);
    } finally {
      setOpening(null);
    }
  }

  return (
    <Card>
      <CardHeader title={`${title} (${count})`} description="Opening this list, and opening a person from it, are each logged. Who viewed or shared is never recorded." />
      {!opened ? (
        <div className="p-5">
          <Button variant="outline" onClick={() => setOpened(true)}>
            <Users className="h-4 w-4" aria-hidden /> Open {title.toLowerCase()} list
          </Button>
        </div>
      ) : query.isPending ? (
        <p className="p-5 text-meta">Loading…</p>
      ) : query.isError ? (
        <p className="p-5 text-sm text-danger">Could not load the list.</p>
      ) : query.data.items.length === 0 ? (
        <p className="p-5 text-meta">Nobody on this list.</p>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {query.data.items.map((p, i) => (
              <li key={`${p.accountId}-${i}`} className="flex items-center justify-between px-5 py-2.5 text-sm">
                <button type="button" onClick={() => openPerson(p.accountId)} disabled={opening !== null} className="text-left font-medium text-navy-700 hover:text-brand-700 disabled:opacity-60">
                  {p.displayName}
                </button>
                <span className="text-caption">{formatDate(p.at)}</span>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between border-t border-line px-5 py-3">
            <span className="text-caption">Page {paging.page} · 50 per page · {query.data.total} total</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={!paging.hasPrevious} onClick={paging.previous}>Previous</Button>
              <Button size="sm" variant="outline" disabled={!query.data.nextCursor} onClick={() => paging.next(query.data.nextCursor)}>Next</Button>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}
