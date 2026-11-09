"use client";

import { useState } from "react";
import { Button, DataTable, Field, Input, Modal, type Column } from "@/components/ui";
import { SearchBox } from "@/components/admin/search-box";
import { useDebounced } from "@/hooks/use-debounced";
import { formatNumber } from "@/lib/format";
import type { PlaceEdit, Region } from "@/types/place";
import { useRegions } from "../hooks/use-places";
import { ConfirmPlaceEdit } from "./confirm-place-edit";

export function RegionsTab({ country }: { country: string }) {
  const [q, setQ] = useState("");
  const query = useRegions(country, useDebounced(q));
  const [editing, setEditing] = useState<Region | null>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState<{ edit: PlaceEdit; summary: string } | null>(null);

  const columns: Column<Region>[] = [
    { key: "name", header: "Region", primary: true, cell: (r) => <span className="font-medium">{r.name}</span>, sortValue: (r) => r.name },
    { key: "records", header: "Records using it", cell: (r) => formatNumber(r.recordsUsing), sortValue: (r) => r.recordsUsing },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        rows={query.data}
        rowKey={(r) => r.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        caption="Regions"
        empty={{ title: "No regions match" }}
        toolbar={<SearchBox label="regions" value={q} onChange={setQ} placeholder="Search regions" />}
        rowActions={(r) => <Button size="sm" variant="outline" onClick={() => { setName(r.name); setEditing(r); }}>Rename</Button>}
      />
      {editing && (
        <Modal
          open
          onClose={() => setEditing(null)}
          title={`Rename ${editing.name}`}
          footer={
            <>
              <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
              <Button
                variant="navy"
                disabled={!name.trim() || name.trim() === editing.name}
                onClick={() => {
                  setPending({ edit: { kind: "region", id: editing.id, changes: { name: name.trim() } }, summary: `Rename region “${editing.name}” to “${name.trim()}”.` });
                  setEditing(null);
                }}
              >
                Review change
              </Button>
            </>
          }
        >
          <Field label="Region name" htmlFor="region-name"><Input id="region-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        </Modal>
      )}
      <ConfirmPlaceEdit edit={pending?.edit ?? null} summary={pending?.summary ?? ""} onClose={() => setPending(null)} />
    </>
  );
}
