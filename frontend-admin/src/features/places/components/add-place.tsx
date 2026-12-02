"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { Button, Field, Input, Modal, Select } from "@/components/ui";
import { useCities, useCreatePlace, useRegions } from "../hooks/use-places";
import type { PlaceCreate } from "@/types/place";

type Kind = PlaceCreate["kind"];

const LABEL: Record<Kind, string> = { country: "country", region: "region", city: "city", area: "area" };

/** AP 4.18: add a country, region, city or area. The API checks the names and logs the addition. */
export function AddPlace({ kind, country }: { kind: Kind; country?: string }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [regionId, setRegionId] = useState("");
  const [cityId, setCityId] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [radius, setRadius] = useState("");
  const regions = useRegions(country ?? "", "");
  const cities = useCities(country ?? "", "");
  const reset = () => {
    setName("");
    setCode("");
    setRegionId("");
    setCityId("");
    setLat("");
    setLng("");
    setRadius("");
    setOpen(false);
  };
  const create = useCreatePlace(reset);

  const num = (v: string) => (v.trim() === "" ? undefined : Number(v));
  const coordsOk = (lat === "" && lng === "") || (Number.isFinite(Number(lat)) && Math.abs(Number(lat)) <= 90 && Number.isFinite(Number(lng)) && Math.abs(Number(lng)) <= 180 && lat !== "" && lng !== "");
  const radiusOk = radius === "" || (Number.isFinite(Number(radius)) && Number(radius) >= 0.1 && Number(radius) <= 500);
  const valid = name.trim().length > 0 && (kind !== "country" || /^[A-Za-z]{2}$/.test(code.trim())) && (kind !== "area" || cityId) && (kind !== "city" || (coordsOk && radiusOk));

  const submit = () => {
    if (!valid) return;
    const n = name.trim();
    if (kind === "country") create.mutate({ kind, code: code.trim().toUpperCase(), name: n });
    else if (kind === "region") create.mutate({ kind, countryCode: country!, name: n });
    else if (kind === "city") create.mutate({ kind, countryCode: country!, name: n, regionId: regionId || undefined, latitude: num(lat), longitude: num(lng), radiusKm: num(radius) });
    else create.mutate({ kind, cityId, name: n });
  };

  const disabled = kind !== "country" && !country;
  return (
    <>
      <Button size="sm" variant="navy" onClick={() => setOpen(true)} disabled={disabled}>
        <Plus className="h-4 w-4" aria-hidden /> Add {LABEL[kind]}
      </Button>
      {open && (
        <Modal
          open
          onClose={reset}
          title={`Add a ${LABEL[kind]}`}
          description="Logged. It shows in pickers straight away."
          footer={
            <>
              <Button variant="outline" onClick={reset}>Cancel</Button>
              <Button variant="navy" loading={create.isPending} disabled={!valid} onClick={submit}>Add {LABEL[kind]}</Button>
            </>
          }
        >
          <div className="space-y-3">
            {kind === "country" && <Field label="Two-letter code" htmlFor="pl-code" required><Input id="pl-code" maxLength={2} placeholder="PK" value={code} onChange={(e) => setCode(e.target.value)} /></Field>}
            {kind === "area" && (
              <Field label="City" htmlFor="pl-city" required>
                <Select id="pl-city" value={cityId} onChange={(e) => setCityId(e.target.value)}>
                  <option value="">Choose a city…</option>
                  {cities.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
            )}
            <Field label={`${LABEL[kind][0].toUpperCase()}${LABEL[kind].slice(1)} name`} htmlFor="pl-name" required><Input id="pl-name" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></Field>
            {kind === "city" && (
              <>
                <Field label="Region" htmlFor="pl-region">
                  <Select id="pl-region" value={regionId} onChange={(e) => setRegionId(e.target.value)}>
                    <option value="">No region</option>
                    {regions.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </Select>
                </Field>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Latitude" htmlFor="pl-lat" error={!coordsOk ? "Latitude and longitude together, within range" : undefined}><Input id="pl-lat" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} /></Field>
                  <Field label="Longitude" htmlFor="pl-lng"><Input id="pl-lng" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} /></Field>
                </div>
                <Field label="Search radius (km, optional)" htmlFor="pl-radius" error={!radiusOk ? "Between 0.1 and 500" : undefined}><Input id="pl-radius" inputMode="decimal" value={radius} onChange={(e) => setRadius(e.target.value)} /></Field>
              </>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
