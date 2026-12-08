"use client";

import { useMemo, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, ChevronRight, Crosshair, Globe, Search } from "lucide-react";
import { Button, Input, Modal, Skeleton, toast } from "@/components/ui";
import { geoService } from "@/services/geo.service";
import { requestLocation, useLocationStore } from "@/stores/location.store";
import { usePlaceStore } from "@/stores/place.store";
import { useDebounced } from "@/hooks/use-debounced";
import { WORLDWIDE } from "@/lib/place";
import { placeAliases } from "@/constants/place-aliases";
import type { SearchPlace } from "@/types/search";

const PAGE = 40;
const FIRST = ["PK", "IN"];
const rank = (code: string) => { const i = FIRST.indexOf(code); return i < 0 ? FIRST.length : i; };

/**
 * Rulebook 4.11.4 place dialog. Step one: the country (Worldwide first, with a search box). Step two: ONE list, the whole
 * country first, then its regions, then its cities (most populous first, rows "City, Region"), with a search box.
 * Cities are searched on the server and loaded 40 at a time, so a country with 150,000 cities never loads at once.
 */
export function PlaceDialog({ initial, onClose, onSelect }: { initial: SearchPlace; onClose: () => void; onSelect: (p: SearchPlace) => void }) {
  const [countryCode, setCountryCode] = useState<string>("");
  const [step, setStep] = useState<1 | 2>(1);
  const countriesQ = useQuery({ queryKey: ["geo", "countries"], queryFn: geoService.countries });
  const country = countriesQ.data?.find((c) => c.code === countryCode);

  /** The device point goes to our own API, which answers with the nearest stored city; the point itself is not kept. */
  function pickCurrentLocation() {
    onClose();
    void requestLocation().then((ok) => {
      const city = useLocationStore.getState().gpsCity;
      if (ok && city) {
        usePlaceStore.getState().setPlace({ countryCode: city.countryCode, placeId: city.id, placeName: city.name, placeKind: "CITY", regionId: city.regionId, regionName: city.region || undefined }, "detected");
        toast.success("Your location", `You are near ${city.name}${city.countryCode ? `, ${city.countryCode}` : ""}.`);
      }
    });
  }

  return (
    <Modal open onClose={onClose} title="Choose a place" description="Results are shown for the place you choose. You can change it at any time.">
      <div className="space-y-4">
        {step === 1 ? (
          <CountryStep
            loading={countriesQ.isLoading}
            error={countriesQ.isError}
            retry={() => void countriesQ.refetch()}
            countries={countriesQ.data ?? []}
            current={initial.countryCode}
            onWorldwide={() => onSelect(WORLDWIDE)}
            onPick={(code) => { setCountryCode(code); setStep(2); }}
          />
        ) : (
          <PlaceStep countryCode={countryCode} countryName={country?.name ?? countryCode} initial={initial} onBack={() => setStep(1)} onSelect={onSelect} />
        )}
        <div className="flex justify-end">
          <Button variant="outline" className="mr-auto" onClick={pickCurrentLocation}><Crosshair className="h-4 w-4" />Use my current location</Button>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
        </div>
      </div>
    </Modal>
  );
}

function CountryStep({ loading, error, retry, countries, current, onWorldwide, onPick }: {
  loading: boolean; error: boolean; retry: () => void; countries: { code: string; name: string }[]; current: string; onWorldwide: () => void; onPick: (code: string) => void;
}) {
  const [filter, setFilter] = useState("");
  const rows = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return [...countries].sort((a, b) => rank(a.code) - rank(b.code) || a.name.localeCompare(b.name)).filter((c) => !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase() === q);
  }, [countries, filter]);
  const showWorldwide = !filter.trim() || "worldwide".includes(filter.trim().toLowerCase());
  return (
    <>
      <p className="text-label">Step 1 of 2 · Country</p>
      <Input placeholder="Find a country" value={filter} onChange={(e) => setFilter(e.target.value)} leftIcon={<Search className="h-4 w-4" />} aria-label="Find a country" />
      <div className="max-h-72 overflow-y-auto rounded-xl border border-line">
        {showWorldwide && (
          <button type="button" onClick={onWorldwide} className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm font-medium hover:bg-navy-50">
            <span className="flex items-center gap-2"><Globe className="h-4 w-4 text-brand-500" aria-hidden />Worldwide</span>
            {!current && <Check className="h-4 w-4 text-brand-500" />}
          </button>
        )}
        {loading && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="mx-4 my-3 h-4" />)}
        {rows.map((c) => (
          <button key={c.code} type="button" onClick={() => onPick(c.code)} className="flex w-full items-center justify-between border-t border-line px-4 py-2.5 text-left text-sm hover:bg-navy-50">
            <span>{c.name}</span>
            {current === c.code ? <Check className="h-4 w-4 text-brand-500" /> : <ChevronRight className="h-4 w-4 text-muted" aria-hidden />}
          </button>
        ))}
        {error && !loading && (
          <p className="px-4 py-6 text-center text-meta">Couldn&apos;t load countries. <button type="button" className="font-medium text-brand-600 hover:underline" onClick={retry}>Try again</button></p>
        )}
        {!loading && !error && rows.length === 0 && !showWorldwide && <p className="px-4 py-6 text-center text-meta">No countries match “{filter}”.</p>}
      </div>
    </>
  );
}

function PlaceStep({ countryCode, countryName, initial, onBack, onSelect }: { countryCode: string; countryName: string; initial: SearchPlace; onBack: () => void; onSelect: (p: SearchPlace) => void }) {
  const [filter, setFilter] = useState("");
  const typed = useDebounced(filter.trim(), 300);
  const q = (placeAliases[typed.toLowerCase()] ?? typed) || undefined; // admin place aliases offer the official name (S 4.3.10)

  const regions = useQuery({ queryKey: ["geo", "regions", countryCode, q ?? ""], queryFn: () => geoService.regions(countryCode, q), staleTime: 5 * 60_000 });
  const cities = useInfiniteQuery({
    queryKey: ["geo", "cities", countryCode, q ?? ""],
    queryFn: ({ pageParam }) => geoService.citiesPage(countryCode, { q, page: pageParam, limit: PAGE }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
    staleTime: 5 * 60_000,
  });
  const cityRows = cities.data?.pages.flatMap((p) => p.cities) ?? [];
  const regionRows = regions.data ?? [];
  const total = cities.data?.pages[0]?.total ?? 0;
  const settling = filter.trim() !== typed;
  const showCountry = !typed || countryName.toLowerCase().includes(typed.toLowerCase());
  const is = (id: string) => initial.placeId === id;

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-label">Step 2 of 2 · {countryName}</p>
        <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="h-4 w-4" />Countries</Button>
      </div>
      <Input placeholder={`Find a region or city in ${countryName}`} value={filter} onChange={(e) => setFilter(e.target.value)} leftIcon={<Search className="h-4 w-4" />} aria-label="Find a region or city" autoFocus />
      <div className="max-h-72 overflow-y-auto rounded-xl border border-line" aria-busy={settling || cities.isFetching}>
        {showCountry && (
          <button type="button" onClick={() => onSelect({ countryCode })} className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm font-medium hover:bg-navy-50">
            <span>All of {countryName}</span>
            {!initial.placeId && initial.countryCode === countryCode && <Check className="h-4 w-4 text-brand-500" />}
          </button>
        )}
        {regionRows.length > 0 && <p className="border-t border-line bg-canvas px-4 py-1.5 text-caption font-medium">Regions</p>}
        {regionRows.map((r) => (
          <button key={r.id} type="button" onClick={() => onSelect({ countryCode, placeId: r.id, placeName: r.name, placeKind: "REGION" })} className="flex w-full items-center justify-between border-t border-line px-4 py-2.5 text-left text-sm hover:bg-navy-50">
            <span>{r.name}</span>
            {is(r.id) && <Check className="h-4 w-4 text-brand-500" />}
          </button>
        ))}
        {(cityRows.length > 0 || cities.isLoading) && <p className="border-t border-line bg-canvas px-4 py-1.5 text-caption font-medium">Cities</p>}
        {cities.isLoading && Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="mx-4 my-3 h-4" />)}
        {cityRows.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onSelect({ countryCode, placeId: c.id, placeName: c.name, placeKind: "CITY", regionId: c.regionId, regionName: c.region || undefined })}
            className="flex w-full items-center justify-between border-t border-line px-4 py-2.5 text-left text-sm hover:bg-navy-50"
          >
            <span>{c.region ? `${c.name}, ${c.region}` : c.name}</span>
            {is(c.id) && <Check className="h-4 w-4 text-brand-500" />}
          </button>
        ))}
        {cities.hasNextPage && (
          <div className="border-t border-line p-2 text-center">
            <Button variant="ghost" size="sm" loading={cities.isFetchingNextPage} onClick={() => void cities.fetchNextPage()}>Show more cities ({total - cityRows.length} left)</Button>
          </div>
        )}
        {(cities.isError || regions.isError) && (
          <p className="px-4 py-6 text-center text-meta">Couldn&apos;t load places. <button type="button" className="font-medium text-brand-600 hover:underline" onClick={() => { void cities.refetch(); void regions.refetch(); }}>Try again</button></p>
        )}
        {!cities.isLoading && !regions.isLoading && !cities.isError && cityRows.length === 0 && regionRows.length === 0 && !showCountry && <p className="px-4 py-6 text-center text-meta">No places match “{filter}”.</p>}
      </div>
    </>
  );
}
