"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button, Card, CardBody, CardHeader, Input, Notice } from "@/components/ui";
import { QueryBoundary } from "@/components/admin/query-boundary";
import type { ReasonList } from "@/types/setting";
import { useReasonListsQuery, useUpdateReasonList } from "../hooks/use-settings";

const REASON_MAX = 80;

function ReasonListEditor({ list }: { list: ReasonList }) {
  const [draft, setDraft] = useState("");
  const save = useUpdateReasonList(() => setDraft(""));
  const add = () => {
    const value = draft.trim();
    if (!value || list.reasons.includes(value)) return;
    save.mutate({ id: list.id, reasons: [...list.reasons, value] });
  };
  return (
    <Card>
      <CardHeader title={list.label} description={`${list.reasons.length} reason${list.reasons.length === 1 ? "" : "s"}`} />
      <CardBody className="space-y-3">
        <ul className="flex flex-wrap gap-1.5">
          {list.reasons.map((r) => (
            <li key={r} className="inline-flex items-center gap-1 rounded-full bg-navy-50 py-1 pr-1 pl-3 text-sm">
              {r}
              <button
                type="button"
                className="rounded-full p-0.5 text-muted hover:bg-navy-100 hover:text-danger disabled:opacity-40"
                aria-label={`Remove reason ${r}`}
                disabled={list.reasons.length === 1 || save.isPending}
                onClick={() => save.mutate({ id: list.id, reasons: list.reasons.filter((x) => x !== r) })}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <label htmlFor={`reason-${list.id}`} className="sr-only">New reason for {list.label}</label>
          <Input id={`reason-${list.id}`} value={draft} maxLength={REASON_MAX} placeholder="New reason" onChange={(e) => setDraft(e.target.value)} />
          <Button type="submit" size="md" variant="outline" disabled={!draft.trim() || list.reasons.includes(draft.trim())} loading={save.isPending}>
            <Plus className="h-4 w-4" aria-hidden /> Add
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}

/** ADMIN_REASON_LISTS (AP 4.4): one fixed list per action, Super Admin only. Every change is logged. */
export function ReasonListsPanel() {
  const query = useReasonListsQuery();
  return (
    <div className="space-y-4">
      <Notice tone="info">
        These are the only reasons an admin can pick. The Remove list reuses the five shared report reasons, so no new reason words are invented without a Super Admin adding them here.
      </Notice>
      <QueryBoundary query={query}>{(lists) => <div className="grid gap-4 lg:grid-cols-2">{lists.map((l) => <ReasonListEditor key={l.id} list={l} />)}</div>}</QueryBoundary>
    </div>
  );
}
