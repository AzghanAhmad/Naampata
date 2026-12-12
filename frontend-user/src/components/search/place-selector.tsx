"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { MapPin } from "lucide-react";
import { geoService } from "@/services/geo.service";
import { usePlaceStore } from "@/stores/place.store";
import { useLocationStore } from "@/stores/location.store";
import { LocationDialogs } from "./location-dialogs";
import { useDialogHost } from "./use-dialog-host";
import { PlaceDialog } from "./place-dialog";
import { cn } from "@/lib/cn";
import { ApiError } from "@/lib/api-client";

/** Country first, then one list of that country's regions and cities; exactly one place (Search S). */
export function PlaceSelector({ className, compact }: { className?: string; compact?: boolean }) {
  const { place, setPlace } = usePlaceStore();
  // One "Choose a place" box at a time, however many selectors are on the page.
  const host = useDialogHost();
  const open = useLocationStore((s) => s.selectorOpen) && host;
  const setOpen = (v: boolean) => useLocationStore.getState().set({ selectorOpen: v });
  const countries = useQuery({ queryKey: ["geo", "countries"], queryFn: geoService.countries });
  const countryName = countries.data?.find((c) => c.code === place.countryCode)?.name ?? place.countryCode;
  // A remembered place that our database does not know (old demo data, a removed city) is dropped, never used to filter results.
  useEffect(() => {
    if (!countries.data || !place.countryCode) return;
    if (!countries.data.some((c) => c.code === place.countryCode)) usePlaceStore.getState().clearPlace();
  }, [countries.data, place.countryCode]);
  useEffect(() => {
    if (!place.placeId || place.placeKind === "REGION") return;
    let live = true;
    geoService.cityContext(place.placeId).catch((e) => {
      if (live && e instanceof ApiError && e.status === 404) usePlaceStore.getState().clearPlace();
    });
    return () => { live = false; };
  }, [place.placeId, place.placeKind]);
  const label = place.placeName ?? (!place.countryCode ? "Worldwide" : compact ? place.countryCode : `All of ${countryName}`);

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
