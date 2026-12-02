"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Crosshair, MapPin, Search } from "lucide-react";
import { Button, Field, Input, Modal, Select, Skeleton, toast } from "@/components/ui";
import { geoService } from "@/services/geo.service";
import { usePlaceStore } from "@/stores/place.store";
import { requestLocation, useLocationStore } from "@/stores/location.store";
import { LocationDialogs } from "./location-dialogs";
import { placeAliases } from "@/constants/place-aliases";
import { cn } from "@/lib/cn";
import { ApiError } from "@/lib/api-client";
import type { SearchPlace } from "@/types/search";

/** Country first, then one list of that country's regions and cities; exactly one place (Search S). */
export function PlaceSelector({ className, compact }: { className?: string; compact?: boolean }) {
  const { place, setPlace } = usePlaceStore();
  const open = useLocationStore((s) => s.selectorOpen);
  const setOpen = (v: boolean) => useLocationStore.getState().set({ selectorOpen: v });
  const countries = useQuery({ queryKey: ["geo", "countries"], queryFn: geoService.countries });
  const countryName = countries.data?.find((c) => c.code === place.countryCode)?.name ?? place.countryCode;
  // A remembered place that our database does not know (old demo data, a removed city) is dropped, never used to filter results.
  useEffect(() => {
    if (!countries.data || !place.countryCode) return;
    if (!countries.data.some((c) => c.code === place.countryCode)) usePlaceStore.getState().clearPlace();
  }, [countries.data, place.countryCode]);
  useEffect(() => {
    if (!place.placeId) return;
    let live = true;
    geoService.cityContext(place.placeId).catch((e) => {
      if (live && e instanceof ApiError && e.status === 404) usePlaceStore.getState().clearPlace();
    });
    return () => { live = false; };
  }, [place.placeId]);
  const label = place.placeName ?? (!place.countryCode ? "Anywhere" : compact ? place.countryCode : `All of ${countryName}`);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex h-10 min-w-0 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm text-ink transition-colors hover:border-slate-300",
          className,
        )}
        aria-label={`Change place, currently ${label}`}
      >
        <MapPin className="h-4 w-4 shrink-0 text-brand-500" aria-hidden />
        <span className="truncate">{label}</span>
      </button>
      <LocationDialogs />
      {open && <PlaceDialog initial={place} onClose={() => setOpen(false)} onSelect={(p) => { setPlace(p); setOpen(false); }} />}
    </>
  );
}

function PlaceDialog({ initial, onClose, onSelect }: { initial: SearchPlace; onClose: () => void; onSelect: (p: SearchPlace) => void }) {
  // With no remembered country, start on the country the device clock points to (Pakistan or India first), never a fixed one.
  const [countryCode, setCountryCode] = useState(initial.countryCode || guessCountry());
  const [filter, setFilter] = useState("");
  const countriesQ = useQuery({ queryKey: ["geo", "countries"], queryFn: geoService.countries });
  const countries = useMemo(() => ({ ...countriesQ, data: countriesQ.data && [...countriesQ.data].sort((a, b) => rank(a.code) - rank(b.code) || a.name.localeCompare(b.name)) }), [countriesQ]);
  const places = useQuery({ queryKey: ["geo", "places", countryCode], queryFn: () => geoService.places(countryCode), enabled: !!countryCode });

  const missing = places.error instanceof ApiError && places.error.status === 404;
  useEffect(() => {
    if (missing) { setCountryCode(""); usePlaceStore.getState().clearPlace(); }
  }, [missing]);

  const options = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const rows = [
      ...(places.data?.cities ?? []).map((c) => ({ id: c.id, name: c.name, sub: c.region, kind: "CITY" as const })),
      ...(places.data?.regions ?? []).map((r) => ({ id: r.id, name: r.name, sub: "Region", kind: "REGION" as const })),
    ];
    const alias = placeAliases[q]; // admin place aliases offer the official name (S 4.3.10)
    return q ? rows.filter((r) => r.name.toLowerCase().includes(q) || r.name === alias) : rows;
  }, [places.data, filter]);

  /** The device point goes to our own API, which answers with the nearest stored city; the point itself is not kept. */
  function pickCurrentLocation() {
    onClose();
    void requestLocation().then((ok) => {
      const city = useLocationStore.getState().gpsCity;
      if (ok && city) {
        usePlaceStore.getState().setPlace({ countryCode: city.countryCode, placeId: city.id, placeName: city.name, placeKind: "CITY" });
        toast.success("Your location", `You are near ${city.name}${city.countryCode ? `, ${city.countryCode}` : ""}.`);
      }
    });
  }

  return (
    <Modal open onClose={onClose} title="Choose a place" description="Results are shown for the place you choose. You can change it at any time.">
      <div className="space-y-4">
        <Field label="Country" htmlFor="place-country">
          <Select id="place-country" value={countryCode} onChange={(e) => { setCountryCode(e.target.value); setFilter(""); }}>
            <option value="">All countries</option>
            {countries.data?.map((c) => (
              <option key={c.code} value={c.code}>{c.name}</option>
            ))}
          </Select>
        </Field>
        <Input placeholder="Find a city or region" disabled={!countryCode} value={filter} onChange={(e) => setFilter(e.target.value)} leftIcon={<Search className="h-4 w-4" />} aria-label="Find a city or region" />
        <div className="max-h-72 overflow-y-auto rounded-xl border border-line">
          <button
            type="button"
            onClick={() => onSelect({ countryCode })}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-navy-50"
          >
            <span className="font-medium">{countryCode ? `All of ${countries.data?.find((c) => c.code === countryCode)?.name ?? ""}` : "Anywhere"}</span>
            {!initial.placeId && initial.countryCode === countryCode && <Check className="h-4 w-4 text-brand-500" />}
          </button>
          {!countryCode ? (
            <p className="border-t border-line px-4 py-4 text-center text-meta">Choose a country to pick a city or region.</p>
          ) : places.isLoading
            ? Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="mx-4 my-3 h-4" />)
            : options.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => onSelect({ countryCode, placeId: o.id, placeName: o.name, placeKind: o.kind })}
                  className="flex w-full items-center justify-between border-t border-line px-4 py-2.5 text-left text-sm hover:bg-navy-50"
                >
                  <span>
                    {o.name} <span className="text-muted">· {o.sub}</span>
                  </span>
                  {initial.placeId === o.id && <Check className="h-4 w-4 text-brand-500" />}
                </button>
              ))}
          {countries.isError && !countries.isLoading && (
            <p className="px-4 py-6 text-center text-meta">
              Couldn&apos;t load countries. <button type="button" className="font-medium text-brand-600 hover:underline" onClick={() => void countries.refetch()}>Try again</button>
            </p>
          )}
          {countryCode && places.isError && !missing && (
            <p className="px-4 py-6 text-center text-meta">
              Couldn&apos;t load places. <button type="button" className="font-medium text-brand-600 hover:underline" onClick={() => void places.refetch()}>Try again</button>
            </p>
          )}
          {countryCode && !places.isLoading && !places.isError && options.length === 0 && <p className="px-4 py-6 text-center text-meta">No places match “{filter}”.</p>}
        </div>
        <div className="flex justify-end">
          <Button variant="outline" className="mr-auto" onClick={pickCurrentLocation}><Crosshair className="h-4 w-4" />Use my current location</Button>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Modal>
  );
}

const FIRST = ["PK", "IN"];
const rank = (code: string) => { const i = FIRST.indexOf(code); return i < 0 ? FIRST.length : i; };
const TZ_COUNTRY: Record<string, string> = { "Asia/Karachi": "PK", "Asia/Kolkata": "IN", "Asia/Calcutta": "IN" };
function guessCountry(): string {
  try {
    return TZ_COUNTRY[Intl.DateTimeFormat().resolvedOptions().timeZone] ?? "";
  } catch {
    return "";
  }
}
