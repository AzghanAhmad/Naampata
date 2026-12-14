"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { Button, EmptyState } from "@/components/ui";
import { geoService } from "@/services/geo.service";
import { isManualPlace, usePlaceStore } from "@/stores/place.store";
import { useLocationStore } from "@/stores/location.store";
import { isCityPlace, placeDisplay, placeFilter, widenPlace, type WidenTarget } from "@/lib/place";
import type { SearchPlace } from "@/types/search";

/**
 * THE place for every discovery screen (R 4.11.1, 4.11.2): the hand pick when there is one, otherwise the area
 * detected from the device location, otherwise nothing (worldwide). `manual` drives the "Viewing ..." banner.
 */
export function useEffectivePlace() {
  const stored = usePlaceStore((s) => s.place);
  const source = usePlaceStore((s) => s.source);
  const gpsCity = useLocationStore((s) => s.gpsCity);
  const manual = isManualPlace({ place: stored, source });
  const countries = useQuery({ queryKey: ["geo", "countries"], queryFn: geoService.countries, staleTime: 5 * 60_000 });

  return useMemo(() => {
    const hasStored = !!(stored.countryCode || stored.placeName);
    const place: SearchPlace =
      hasStored || !gpsCity ? stored : { countryCode: gpsCity.countryCode, placeId: gpsCity.id, placeName: gpsCity.name, placeKind: "CITY", regionId: gpsCity.regionId, regionName: gpsCity.region || undefined, viaGps: true };
    const countryName = countries.data?.find((c) => c.code === place.countryCode)?.name;
    return { place, manual, countryName, label: placeDisplay(place, countryName), filter: placeFilter(place) };
  }, [stored, gpsCity, manual, countries.data]);
}

/** Centre point of a chosen city: the origin for "Nearest" (R 4.11.3). Regions and countries have no centre. */
export function usePlaceOrigin(place: SearchPlace) {
  const cityId = place.placeKind === "CITY" ? place.placeId : undefined;
  const q = useQuery({ queryKey: ["geo", "city-context", cityId], queryFn: () => geoService.cityContext(cityId as string), enabled: !!cityId, staleTime: 10 * 60_000 });
  return q.data ? { lat: q.data.lat, lng: q.data.lng } : undefined;
}

/** The wider place for the empty screen. A city we only know by id gets its region from the API first. */
export function useWidenTarget(place: SearchPlace, countryName?: string): WidenTarget | null {
  // An old remembered place (no region, maybe no placeKind) gets its region from the API; only a city the DB has no region for goes straight to the country.
  const needsRegion = isCityPlace(place) && !place.regionId;
  const ctx = useQuery({ queryKey: ["geo", "city-region", place.placeId], queryFn: () => geoService.cityRegion(place.placeId as string), enabled: needsRegion, staleTime: 10 * 60_000 });
  return useMemo(() => {
    if (needsRegion && ctx.isLoading) return null; // no flash of "Widen to Pakistan" while the region is on its way
    const full: SearchPlace = needsRegion && ctx.data?.regionId ? { ...place, placeKind: "CITY", regionId: ctx.data.regionId, regionName: ctx.data.regionName } : place;
    return widenPlace(full, countryName);
  }, [place, needsRegion, ctx.data, ctx.isLoading, countryName]);
}

/** "Viewing [place] · Back to my area", shown while the place is chosen by hand (R 4.11.9); never for the detected one. */
export function PlaceBanner({ className, wrap }: { className?: string; /** Centre it in the page container (for full-width layouts). */ wrap?: boolean }) {
  const { manual, label } = useEffectivePlace();
  if (!manual) return null;
  const bar = (
    <div role="status" className={`flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-navy-50 px-4 py-2 text-sm text-navy-900 ${className ?? ""}`}>
      <span>
        Viewing <strong className="font-semibold">{label}</strong>
      </span>
      <span aria-hidden>·</span>
      <button type="button" onClick={() => usePlaceStore.getState().backToMyArea()} className="font-medium text-brand-600 hover:underline">
        Back to my area
      </button>
    </div>
  );
  return wrap ? <div className="container-page pt-4">{bar}</div> : bar;
}

/** Read-only chip with the current place; it opens the shared place dialog (R 4.11.1). */
export function PlaceChip({ className }: { className?: string }) {
  const { label } = useEffectivePlace();
  return (
    <button
      type="button"
      onClick={() => useLocationStore.getState().set({ selectorOpen: true })}
      className={`inline-flex h-10 min-w-0 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm text-ink transition-colors hover:border-slate-300 ${className ?? ""}`}
      aria-label={`Place: ${label}. Change place`}
    >
      <MapPin className="h-4 w-4 shrink-0 text-brand-500" aria-hidden />
      <span className="truncate">{label}</span>
    </button>
  );
}

/** Empty discovery screen: names the place and offers the next wider one (R 4.11.4.2). */
export function PlaceEmptyState({ filtersActive, onClearFilters }: { filtersActive?: boolean; onClearFilters?: () => void }) {
  const { place, label, countryName } = useEffectivePlace();
  const widen = useWidenTarget(place, countryName);
  const named = place.countryCode || place.placeName;
  return (
    <EmptyState
      title={named ? `No live content in ${label} yet` : "No live content yet"}
      description="Try a wider place or fewer filters."
      action={
        <>
          {widen && <Button onClick={() => usePlaceStore.getState().setPlace(widen.place)}>Widen to {widen.label}</Button>}
          {filtersActive && onClearFilters && <Button variant="outline" onClick={onClearFilters}>Clear filters</Button>}
        </>
      }
    />
  );
}
