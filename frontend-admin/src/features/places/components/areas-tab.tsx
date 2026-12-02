"use client";

import { useState } from "react";
import { Button, DataTable, Field, Input, Modal, type Column } from "@/components/ui";
import { SearchBox } from "@/components/admin/search-box";
import { useDebounced } from "@/hooks/use-debounced";
import type { Area, PlaceEdit } from "@/types/place";
import { useAreas } from "../hooks/use-places";
import { ConfirmPlaceEdit } from "./confirm-place-edit";
import { AddPlace } from "./add-place";

/** AP 4.18 Areas: name and city. (The API holds no centre point, source or usage counts for areas yet.) */
export function AreasTab({ country }: { country: string }) {
  const [q, setQ] = useState("");
  const query = useAreas(country, useDebounced(q));
  const [renaming, setRenaming] = useState<Area | null>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState<{ edit: PlaceEdit; summary: string; danger?: boolean } | null>(null);

  const columns: Column<Area>[] = [
    { key: "name", header: "Area", primary: true, cell: (a) => <span className="font-medium">{a.name}</span>, sortValue: (a) => a.name },
    { key: "city", header: "City", cell: (a) => a.cityName },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        rows={query.data}
        rowKey={(a) => a.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        caption="Areas"
        empty={{ title: "No areas match" }}
        toolbar={<div className="flex flex-wrap items-center gap-2"><SearchBox label="areas" value={q} onChange={setQ} placeholder="Search areas or cities" /><AddPlace kind="area" country={country} /></div>}
        rowActions={(a) => (
          <div className="flex flex-wrap justify-end gap-1.5">
            <Button size="sm" variant="outline" onClick={() => { setName(a.name); setRenaming(a); }}>Rename</Button>
            <Button size="sm" variant="ghost" onClick={() => setPending({ edit: { kind: "area", id: a.id, changes: { hidden: !a.hidden } }, summary: `${a.hidden ? "Show" : "Hide"} the area “${a.name}”.`, danger: !a.hidden })}>
              {a.hidden ? "Show" : "Hide"}
            </Button>
          </div>
        )}
      />
      {renaming && (
        <Modal
          open
          onClose={() => setRenaming(null)}
          title={`Rename ${renaming.name}`}
          footer={
            <>
              <Button variant="outline" onClick={() => setRenaming(null)}>Cancel</Button>
              <Button
                variant="navy"
                disabled={!name.trim() || name.trim() === renaming.name}
                onClick={() => {
                  setPending({ edit: { kind: "area", id: renaming.id, changes: { name: name.trim() } }, summary: `Rename area “${renaming.name}” to “${name.trim()}”.` });
                  setRenaming(null);
                }}
              >
                Review change
              </Button>
            </>
          }
        >
          <Field label="Area name" htmlFor="area-name"><Input id="area-name" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        </Modal>
      )}
      <ConfirmPlaceEdit edit={pending?.edit ?? null} summary={pending?.summary ?? ""} danger={pending?.danger} onClose={() => setPending(null)} />
    </>
  );
}
