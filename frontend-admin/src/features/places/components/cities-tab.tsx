"use client";

import { useState } from "react";
import { Badge, Button, DataTable, Field, Input, Modal, Select, type Column } from "@/components/ui";
import { SearchBox } from "@/components/admin/search-box";
import { useDebounced } from "@/hooks/use-debounced";
import type { City, PlaceEdit } from "@/types/place";
import { useCities, useRegions } from "../hooks/use-places";
import { ConfirmPlaceEdit } from "./confirm-place-edit";
import { AddPlace } from "./add-place";

function CityForm({ city, onClose, onReview }: { city: City; onClose: () => void; onReview: (edit: PlaceEdit, summary: string) => void }) {
  const [form, setForm] = useState({ name: city.name, region: city.region, radiusKm: String(city.radiusKm) });
  const regions = useRegions(city.countryCode, "");
  const radius = Number(form.radiusKm);
  const radiusError = !Number.isFinite(radius) || radius <= 0 || radius > 200 ? "Enter a radius between 1 and 200 km" : undefined;
  const nameError = form.name.trim() ? undefined : "Enter a name";
  return (
    <Modal
      open
      onClose={onClose}
      title={`Edit ${city.name}`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button
            variant="navy"
            disabled={Boolean(radiusError || nameError)}
            onClick={() =>
              onReview(
                { kind: "city", id: city.id, changes: { name: form.name.trim(), region: form.region !== city.region ? form.region : undefined, radiusKm: radius !== city.radiusKm ? radius : undefined } },
                `${city.name}: name “${form.name.trim()}”, region “${form.region}”, radius ${radius} km${radius !== city.radiusKm ? " (set by hand)" : ""}.`,
              )
            }
          >
            Review change
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" htmlFor="city-name" error={nameError}><Input id="city-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Region" htmlFor="city-region">
          <Select id="city-region" value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })}>
            {!regions.data?.some((r) => r.name === city.region) && <option value={city.region}>{city.region}</option>}
            {regions.data?.map((r) => <option key={r.id} value={r.name}>{r.name}</option>)}
          </Select>
        </Field>
        <Field label="Radius (km)" htmlFor="city-radius" error={radiusError} hint="Changing it sets the radius by hand."><Input id="city-radius" inputMode="decimal" value={form.radiusKm} onChange={(e) => setForm({ ...form, radiusKm: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

export function CitiesTab({ country }: { country: string }) {
  const [q, setQ] = useState("");
  const query = useCities(country, useDebounced(q));
  const [editing, setEditing] = useState<City | null>(null);
  const [pending, setPending] = useState<{ edit: PlaceEdit; summary: string; danger?: boolean } | null>(null);

  const columns: Column<City>[] = [
    { key: "name", header: "City", primary: true, cell: (c) => (<span className="font-medium">{c.name} {c.hidden && <Badge tone="warning">Hidden</Badge>}</span>), sortValue: (c) => c.name },
    { key: "region", header: "Region", cell: (c) => c.region },
    { key: "country", header: "Country", cell: (c) => c.countryCode, hideable: true },
    { key: "radius", header: "Radius", cell: (c) => `${c.radiusKm} km`, sortValue: (c) => c.radiusKm },
    { key: "mode", header: "Radius source", cell: (c) => <Badge tone={c.radiusMode === "auto" ? "neutral" : "info"}>{c.radiusMode === "auto" ? "Auto" : "Set by hand"}</Badge> },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        rows={query.data}
        rowKey={(c) => c.id}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        caption="Cities"
        empty={{ title: "No cities match" }}
        toolbar={<div className="flex flex-wrap items-center gap-2"><SearchBox label="cities" value={q} onChange={setQ} placeholder="Search cities" /><AddPlace kind="city" country={country} /></div>}
        rowActions={(c) => (
          <div className="flex flex-wrap justify-end gap-1.5">
            <Button size="sm" variant="outline" onClick={() => setEditing(c)}>Edit</Button>
            {c.radiusMode === "manual" && (
              <Button size="sm" variant="ghost" onClick={() => setPending({ edit: { kind: "city_auto_radius", id: c.id }, summary: `Return ${c.name} to the automatic radius.` })}>Return to automatic</Button>
            )}
            <Button size="sm" variant="ghost" className={c.hidden ? undefined : "text-danger"} onClick={() => setPending({ edit: { kind: "city_hide", id: c.id, hidden: !c.hidden }, summary: c.hidden ? `Show ${c.name} again.` : `Hide ${c.name} everywhere it appears.`, danger: !c.hidden })}>
              {c.hidden ? "Show city" : "Hide city"}
            </Button>
          </div>
        )}
      />
      {editing && (
        <CityForm
          city={editing}
          onClose={() => setEditing(null)}
          onReview={(edit, summary) => {
            setEditing(null);
            setPending({ edit, summary });
          }}
        />
      )}
      <ConfirmPlaceEdit edit={pending?.edit ?? null} summary={pending?.summary ?? ""} danger={pending?.danger} onClose={() => setPending(null)} />
    </>
  );
}
