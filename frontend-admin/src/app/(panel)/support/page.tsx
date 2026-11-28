"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Can } from "@/components/auth/can";
import { Button, DataTable, Select, Tabs, type Column } from "@/components/ui";
import { CopyrightNoticeDialog } from "@/features/support/components/copyright-notice-dialog";
import { SearchBox } from "@/components/admin/search-box";
import { StateBadge } from "@/components/admin/state-badge";
import { useTickets, useTopics } from "@/features/support/hooks/use-support";
import { useDebounced } from "@/hooks/use-debounced";
import { useCursor } from "@/hooks/use-cursor";
import { useMocks } from "@/config/env";
import { timeAgo } from "@/lib/format";
import type { SupportTicket, TicketState } from "@/types/support";

const columns: Column<SupportTicket>[] = [
  { key: "number", header: "Ticket", primary: true, cell: (t) => (<div><p className="font-medium">{t.subject}</p><p className="text-caption">{t.number}</p></div>) },
  { key: "topic", header: "Topic", cell: (t) => t.topic, hideable: true },
  { key: "from", header: "From", cell: (t) => (<div><p>{t.fromName}</p><p className="text-caption">{t.fromEmail}</p></div>) },
    { key: "state", header: "State", cell: (t) => <StateBadge state={t.state} /> },
  { key: "age", header: "Age", cell: (t) => timeAgo(t.createdAt), sortValue: (t) => t.createdAt },
  { key: "agent", header: "Agent", cell: (t) => t.assignedAgent ?? <span className="text-muted">Unassigned</span>, hideable: true },
];

type Filter = TicketState | "all";

export default function SupportInboxPage() {
  const router = useRouter();
  const [state, setState] = useState<Filter>("Open");
  const [q, setQ] = useState("");
  const [topic, setTopic] = useState("");
  const [filing, setFiling] = useState(false);
  const topics = useTopics();
  const debounced = useDebounced(q);
  const paging = useCursor();
  const query = useTickets({ state: state === "all" ? undefined : state, topic: topic || undefined, q: debounced || undefined }, paging.cursor);
  return (
    <RequirePermission permission="support.read">
      <PageHeader title="Support Inbox" description="From the Contact Us form. Open → Answered → Closed; Answered closes by itself after 14 days of silence. No reply time is promised. A closed ticket is purged 12 months after it closes (Rulebook 11.3)." /* NO BACKEND YET: copyright complaints are not in the API. */
        actions={useMocks ? <Can permission="FILE_COPYRIGHT_NOTICE"><Button variant="outline" onClick={() => setFiling(true)}>File a copyright report for a notice</Button></Can> : undefined} />
      <Tabs<Filter>
        className="mb-4"
        value={state}
        onChange={(v) => { setState(v); paging.reset(); }}
        items={[{ value: "Open", label: "Open" }, { value: "Answered", label: "Answered" }, { value: "Closed", label: "Closed" }, { value: "all", label: "All" }]}
      />
      <DataTable
        columns={columns}
        rows={query.data?.items}
        rowKey={(t) => t.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        onRowClick={(t) => router.push(`/support/${t.id}`)}
        caption="Support tickets"
        empty={{ title: "No tickets here", description: "Nothing matches this state and search." }}
        toolbar={
          <div className="flex w-full flex-wrap items-center gap-2">
            <div className="min-w-60 flex-1"><SearchBox label="tickets" value={q} onChange={(v) => { setQ(v); paging.reset(); }} placeholder="Ticket number, subject, name, email" /></div>
            <Select aria-label="Topic" className="w-52" value={topic} onChange={(e) => { setTopic(e.target.value); paging.reset(); }}>
              <option value="">All topics</option>
              {topics.data?.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </div>
        }
        pagination={{
          hasPrevious: paging.hasPrevious,
          hasNext: Boolean(query.data?.nextCursor),
          onPrevious: paging.previous,
          onNext: () => paging.next(query.data?.nextCursor),
          loading: query.isFetching,
          summary: query.data?.total !== undefined ? `${query.data.total} tickets · page ${paging.page}` : undefined,
        }}
      />
      {filing && <CopyrightNoticeDialog onClose={() => setFiling(false)} />}
    </RequirePermission>
  );
}
