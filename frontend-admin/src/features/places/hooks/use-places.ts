"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { placesService } from "@/services/places.service";
import { toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { GeoUpdateSource, PlaceCreate, PlaceEdit } from "@/types/place";

export const useCountries = () => useQuery({ queryKey: ["places", "countries"], queryFn: placesService.countries, staleTime: 5 * 60_000 });
export const useCities = (country: string, q: string) => useQuery({ queryKey: ["places", "cities", country, q], queryFn: () => placesService.cities(country, q) });
export const useRegions = (country: string, q: string) => useQuery({ queryKey: ["places", "regions", country, q], queryFn: () => placesService.regions(country, q) });
export const useAreas = (country: string, q: string) => useQuery({ queryKey: ["places", "areas", country, q], queryFn: () => placesService.areas(country, q) });
export const useUpdateReport = (country: string, q: string) => useQuery({ queryKey: ["places", "report", country, q], queryFn: () => placesService.updateReport(country, q) });

export const useGeoUpdates = () => useQuery({ queryKey: ["places", "geo-updates"], queryFn: placesService.geoUpdates });

export function useApplyGeoUpdate(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (source: GeoUpdateSource) => placesService.applyGeoUpdate(source),
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: ["places"] });
      toast.success(`${s.source} update applied`, "Logged. Check the update report for differences.");
      onDone?.();
    },
    onError: (e) => toast.error("Update not applied", errorMessage(e)),
  });
}

/** Rulebook 4.4.10.2: the confirm names the affected records. The API reports the count after the save, so before it this is null. */
export const useImpact = (edit: PlaceEdit | null) =>
  useQuery({ queryKey: ["places", "impact", edit], queryFn: () => placesService.previewImpact(), enabled: Boolean(edit), gcTime: 0 });

export function useCreatePlace(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PlaceCreate) => placesService.create(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["places"] });
      toast.success("Place added", "The addition is logged.");
      onDone?.();
    },
    onError: (e) => toast.error("Not added", errorMessage(e)),
  });
}

export function useApplyPlaceEdit(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (edit: PlaceEdit) => placesService.apply(edit),
    onSuccess: (affected) => {
      qc.invalidateQueries({ queryKey: ["places"] });
      toast.success("Place updated", `${affected.toLocaleString("en-US")} ${affected === 1 ? "record" : "records"} affected. The change is logged.`);
      onDone?.();
    },
    onError: (e) => toast.error("Not saved", errorMessage(e)),
  });
}
