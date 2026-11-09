"use client";

import { useState } from "react";
import { Badge, Button, DataTable, Field, Input, Modal, type Column } from "@/components/ui";
import { SearchBox } from "@/components/admin/search-box";
import { useDebounced } from "@/hooks/use-debounced";
import { formatNumber } from "@/lib/format";
import type { Area, PlaceEdit } from "@/types/place";
import { useAreas } from "../hooks/use-places";
import { ConfirmPlaceEdit } from "./confirm-place-edit";

/** AP 4.18 Areas: name, city, centre, source, usage, checked count, hidden, centre Auto / Set by hand. */
export function AreasTab({ country }: { country: string }) {
  const [q, setQ] = useState("");
  const query = useAreas(country, useDebounced(q));
  const [renaming, setRenaming] = useState<Area | null>(null);
  const [name, setName] = useState("");
  const [pending, setPending] = useState<{ edit: PlaceEdit; summary: string; danger?: boolean } | null>(null);

  const columns: Column<Area>[] = [
    { key: "name", header: "Area", primary: true, cell: (a) => <span className="font-medium">{a.name}</span>, sortValue: (a) => a.name },
    { key: "city", header: "City", cell: (a) => a.cityName },
    { key: "centre", header: "Centre point", cell: (a) => (<span className="text-xs tabular-nums">{a.centre.lat.toFixed(4)}, {a.centre.lng.toFixed(4)} <Badge tone={a.centreMode === "auto" ? "neutral" : "info"}>{a.centreMode === "auto" ? "Auto" : "Set by hand"}</Badge></span>), hideable: true },
    { key: "source", header: "Source", cell: (a) => a.source, hideable: true },
    { key: "usage", header: "Listings & venues", cell: (a) => formatNumber(a.listingsAndVenues), sortValue: (a) => a.listingsAndVenues },
    { key: "checked", header: "Checked", cell: (a) => a.checkedCount, hideable: true },
    { key: "hidden", header: "Hidden", cell: (a) => (a.hidden ? <Badge tone="warning">Hidden</Badge> : "No") },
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
        toolbar={<SearchBox label="areas" value={q} onChange={setQ} placeholder="Search areas or cities" />}
        rowActions={(a) => (
          <div className="flex flex-wrap justify-end gap-1.5">
            <Button size="sm" variant="outline" onClick={() => { setName(a.name); setRenaming(a); }}>Rename</Button>
            <Button size="sm" variant="ghost" onClick={() => setPending({ edit: { kind: "area", id: a.id, changes: { hidden: !a.hidden } }, summary: `${a.hidden ? "Show" : "Hide"} the area “${a.name}”.`, danger: !a.hidden })}>
              {a.hidden ? "Show" : "Hide"}
            </Button>
            {a.centreMode === "manual" && (
              <Button size="sm" variant="ghost" onClick={() => setPending({ edit: { kind: "area_auto_centre", id: a.id }, summary: `Return the centre point of “${a.name}” to automatic.` })}>Return to automatic</Button>
            )}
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
