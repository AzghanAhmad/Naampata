"use client";

import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button, DataTable, Field, Input, type Column } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { CATALOGUE_REASONS, joinReason } from "@/constants/reasons";
import { SearchBox } from "@/components/admin/search-box";
import { DOMAIN_PATTERN, type ListMeta } from "@/constants/lists";
import { formatDate } from "@/lib/format";
import type { EditableList, ListEntry } from "@/types/setting";
import { useAddListEntry, useRemoveListEntry, useRenameListEntry } from "../hooks/use-settings";

function entrySchema(isDomain: boolean) {
  return z.object({
    value: z
      .string()
      .trim()
      .min(1, "Enter a value")
      .max(120)
      .refine((v) => !isDomain || DOMAIN_PATTERN.test(v), "Enter a domain like example.com"),
  });
}

export function ListEditor({ list, meta }: { list: EditableList; meta: ListMeta }) {
  const isDomain = list.id === "link-domains" || list.id === "disposable-email-domains";
  const [q, setQ] = useState("");
  const [removing, setRemoving] = useState<ListEntry | null>(null);
  const { register, handleSubmit, reset, formState } = useForm<{ value: string }>({ resolver: zodResolver(entrySchema(isDomain)), defaultValues: { value: "" } });
  const [adding, setAdding] = useState<string | null>(null);
  const add = useAddListEntry(list.id, () => { reset({ value: "" }); setAdding(null); });
  const remove = useRemoveListEntry(list.id, () => setRemoving(null));
  const [renaming, setRenaming] = useState<ListEntry | null>(null);
  const [newName, setNewName] = useState("");
  const rename = useRenameListEntry(list.id, () => setRenaming(null));
  const rows = useMemo(() => list.entries.filter((e) => e.value.toLowerCase().includes(q.trim().toLowerCase())), [list.entries, q]);

  const columns: Column<ListEntry>[] = [
    { key: "value", header: "Entry", primary: true, cell: (e) => <span className="font-medium">{e.value}</span>, sortValue: (e) => e.value },
    { key: "by", header: "Added by", cell: (e) => e.addedBy },
    { key: "at", header: "Added", cell: (e) => formatDate(e.addedAt), sortValue: (e) => e.addedAt },
  ];

  return (
    <div className="space-y-4">
      {meta.canAdd && (
        <form onSubmit={handleSubmit((v) => setAdding(v.value))} className="flex flex-wrap items-start gap-2 rounded-2xl border border-line bg-surface p-4 shadow-card" noValidate>
          <div className="min-w-60 flex-1">
            <label htmlFor="new-entry" className="sr-only">New entry</label>
            <Input id="new-entry" placeholder={meta.placeholder} invalid={!!formState.errors.value} {...register("value")} />
            {formState.errors.value && <p role="alert" className="mt-1 text-xs font-medium text-danger">{formState.errors.value.message}</p>}
          </div>
          <Button type="submit" variant="navy" ><Plus className="h-4 w-4" aria-hidden /> Add</Button>
        </form>
      )}
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(e) => e.id}
        caption={list.name}
        empty={{ title: q ? "No entry matches" : "This list is empty" }}
        toolbar={<SearchBox label={list.id} value={q} onChange={setQ} placeholder="Search this list" />}
        rowActions={
          meta.canRemove || meta.canRename
            ? (e) => (
                <div className="flex justify-end gap-1.5">
                  {meta.canRename && (
                    <Button size="sm" variant="ghost" onClick={() => { setNewName(e.value); setRenaming(e); }} aria-label={`Rename ${e.value}`}>
                      <Pencil className="h-4 w-4" /> Rename
                    </Button>
                  )}
                  {meta.canRemove && (
                    <Button size="sm" variant="ghost" className="text-danger" onClick={() => setRemoving(e)} aria-label={`Remove ${e.value}`}>
                      <Trash2 className="h-4 w-4" /> Remove
                    </Button>
                  )}
                </div>
              )
            : undefined
        }
      />
      {renaming && (
        <ReasonDialog
          open
          onClose={() => setRenaming(null)}
          title={`Rename ${renaming.value}`}
          description="Logged. Everything filed under it keeps it under the new name."
          reasons={CATALOGUE_REASONS.rename}
          confirmLabel="Rename"
          pending={rename.isPending}
          confirmDisabled={!newName.trim() || newName.trim() === renaming.value}
          onConfirm={(v) => rename.mutate({ entryId: renaming.id, value: newName, reason: joinReason(v.reason, v.note) })}
        >
          <Field label="New name" htmlFor="list-rename"><Input id="list-rename" maxLength={120} value={newName} onChange={(e) => setNewName(e.target.value)} /></Field>
        </ReasonDialog>
      )}
      {adding !== null && (
        <ReasonDialog
          open
          onClose={() => setAdding(null)}
          title={`Add “${adding}” to ${list.name}?`}
          description="Logged."
          reasons={CATALOGUE_REASONS.add}
          confirmLabel="Add"
          pending={add.isPending}
          onConfirm={(v) => add.mutate({ value: adding, reason: joinReason(v.reason, v.note) })}
        />
      )}
      <ReasonDialog
        open={Boolean(removing)}
        onClose={() => setRemoving(null)}
        onConfirm={(v) => removing && remove.mutate({ entryId: removing.id, reason: joinReason(v.reason, v.note) })}
        pending={remove.isPending}
        reasons={CATALOGUE_REASONS.remove}
        tone="danger"
        title={`Remove “${removing?.value ?? ""}”?`}
        description={`It leaves the ${list.name} list. This is logged; it can be added again later.`}
        confirmLabel="Remove"
      />
    </div>
  );
}
