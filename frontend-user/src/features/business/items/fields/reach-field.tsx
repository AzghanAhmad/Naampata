"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFormContext } from "react-hook-form";
import { Field, Notice, Select } from "@/components/ui";
import { haversineKm } from "@/features/items/lib/location";
import type { OwnerListing } from "@/services/business.service";
import { FAR_CITY_LABEL, REACH_LEVEL_LABEL, type ItemKind, type LatLng, type ReachLevel } from "@/types/item";
import type { ServiceArea } from "@/types/listing";
import type { ItemValues } from "../../schemas/item.schema";
import { useCityInfo, useCountries, usePlaces } from "../use-items";
import { ChoiceField, useErr } from "./field-utils";

const LEVELS: ReachLevel[] = ["CITY", "REGIONAL", "NATIONAL", "WORLDWIDE"];
const CEILING: Record<ServiceArea["kind"], number> = { CITY: 0, REGIONAL: 1, NATIONAL: 2, INTERNATIONAL: 3 };
const SA_WORDS: Record<ServiceArea["kind"], string> = { CITY: "City", REGIONAL: "Regional", NATIONAL: "National", INTERNATIONAL: "International" };
const FAR_CITY_THRESHOLD_KM = 100; // Rule 4.7.1, ADMIN

/**
 * AU 4.1 field 15 / Rules 4.5, 4.6.8, 4.11.4.4: one level, one place from the geo database, never wider than
 * the listing's service area — except the venue's own city at City level (Rule 4.6.8.1).
 *
 * TODO(spec): the listing's ServiceArea type carries only its kind, not the chosen city/region/countries, so the
 * places "inside the service area" are approximated from the listing's own address until that is stored.
 */
export function ReachField({ kind, listing, prefill = true }: { kind: ItemKind; listing: OwnerListing; prefill?: boolean }) {
  const { watch, setValue } = useFormContext<ItemValues>();
  const err = useErr();
  const level = watch("reachLevel");
  const placeId = watch("reachPlaceId");
  const delivery = watch("delivery");
  const venueMode = watch("venueMode");
  const venue = watch("venue");
  const farRequired = watch("farRequired");
  const touched = useRef(!prefill);

  const a = listing.address;
  const sa = listing.serviceArea;
  const ceiling = CEILING[sa.kind];
  const countries = useCountries();
  const places = usePlaces(a.countryCode);
  const hasVenueField = kind === "EVENT" || kind === "AUCTION";
  const online = delivery === "ONLINE";

  // The item's real pin for Rule 4.7.1: the venue pin for Events and Auctions (exception 21), else the listing pin.
  const venueCity = useMemo(
    () => (hasVenueField && !online ? (venueMode === "LISTING_ADDRESS" ? { id: a.cityId, name: a.cityName } : venue.cityId ? { id: venue.cityId, name: venue.cityName } : null) : null),
    [hasVenueField, online, venueMode, a.cityId, a.cityName, venue.cityId, venue.cityName],
  );
  const realPin: LatLng | null = hasVenueField ? (online ? null : venueMode === "LISTING_ADDRESS" ? a.pin ?? null : venue.pinOk ? venue.pin : null) : a.pin ?? null;

  const listingRegion = places.data?.cities.find((c) => c.id === a.cityId)?.region;
  const regionsCount = places.data?.regions.length ?? 0;
  const levels = LEVELS.filter((l) => l !== "REGIONAL" || regionsCount >= 2 || !places.data); // Rule 4.2.2

  const options = useMemo(() => {
    const d = places.data;
    if (!d) return [] as { id: string; name: string }[];
    if (level === "CITY") {
      const inArea = d.cities.filter((c) => (sa.kind === "CITY" ? c.id === a.cityId : sa.kind === "REGIONAL" ? c.region === listingRegion : true));
      const list = inArea.map((c) => ({ id: c.id, name: `${c.name}, ${c.region}` }));
      const vc = venueCity && d.cities.find((c) => c.id === venueCity.id);
      if (venueCity && !list.some((c) => c.id === venueCity.id)) list.push({ id: venueCity.id, name: vc ? `${vc.name}, ${vc.region} (the venue's city)` : venueCity.name });
      return list;
    }
    if (level === "REGIONAL") return d.regions.filter((r) => sa.kind !== "REGIONAL" || r.name === listingRegion).map((r) => ({ id: r.id, name: r.name }));
    if (level === "NATIONAL") {
      const intl = sa.kind === "INTERNATIONAL" && Array.isArray(sa.countries) ? sa.countries : null;
      return (countries.data ?? []).filter((c) => (intl ? intl.includes(c.code) : c.code === a.countryCode)).map((c) => ({ id: c.code, name: c.name }));
    }
    return [];
  }, [places.data, countries.data, level, sa, a.cityId, a.countryCode, listingRegion, venueCity]);

  const setPlace = (id: string, name: string) => {
    setValue("reachPlaceId", id, { shouldDirty: true, shouldValidate: !!id });
    setValue("reachPlaceName", name.replace(" (the venue's city)", ""), { shouldDirty: true });
  };

  // Rule 4.5.2: pre-fill with the venue city, or the listing's city for an online item, until the owner changes it.
  useEffect(() => {
    if (touched.current) return;
    const target = venueCity ?? { id: a.cityId, name: a.cityName };
    const city = places.data?.cities.find((c) => c.id === target.id);
    setValue("reachLevel", "CITY");
    setPlace(target.id, city ? `${city.name}, ${city.region}` : target.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venueCity?.id, online, places.data]);

  // Rule 4.7.1 / AU 4.1.4: a city far from the venue pin needs a declaration, never when online or the city holds the pin.
  const target = useCityInfo(level === "CITY" ? placeId || undefined : undefined);
  useEffect(() => {
    let need = false;
    if (level === "CITY" && !online && realPin && target.data) {
      const d = haversineKm(realPin, target.data.center);
      need = d > FAR_CITY_THRESHOLD_KM && d > target.data.radiusKm;
    }
    if (need !== farRequired) setValue("farRequired", need);
    if (!need) setValue("farDeclaration", "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, online, realPin?.lat, realPin?.lng, target.data]);

  const greyHint = `Your listing's service area is ${SA_WORDS[sa.kind]}. Widen it on your profile to reach further.`;
  const chosenName = options.find((o) => o.id === placeId)?.name;
  return (
    <div className="space-y-3">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Reach" htmlFor="reachLevel" required hint={ceiling < 3 ? greyHint : undefined}>
          <Select id="reachLevel" value={level} onChange={(e) => {
            touched.current = true;
            const next = e.target.value as ReachLevel;
            setValue("reachLevel", next, { shouldDirty: true });
            if (next === "WORLDWIDE") setPlace("", "Worldwide");
            else if (next === "NATIONAL" && !(sa.kind === "INTERNATIONAL" && Array.isArray(sa.countries))) setPlace(a.countryCode, a.countryName);
            else if (next === "REGIONAL" && sa.kind === "REGIONAL") {
              const r = places.data?.regions.find((x) => x.name === listingRegion);
              setPlace(r?.id ?? "", r?.name ?? "");
            } else setPlace("", "");
          }}>
            {/* Rule 4.11.4.4: levels above the service area are greyed, not hidden. */}
            {levels.map((l) => <option key={l} value={l} disabled={LEVELS.indexOf(l) > ceiling}>{REACH_LEVEL_LABEL[l]}</option>)}
          </Select>
        </Field>
        {level !== "WORLDWIDE" && (
          <Field label="Place" htmlFor="reachPlaceId" required error={err("reachPlaceId")}>
            <Select id="reachPlaceId" value={placeId} invalid={!!err("reachPlaceId")} onChange={(e) => {
              touched.current = true;
              setPlace(e.target.value, options.find((o) => o.id === e.target.value)?.name ?? "");
            }}>
              <option value="">Choose a place</option>
              {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </Select>
          </Field>
        )}
      </div>
      {level === "CITY" && venueCity && placeId && placeId !== venueCity.id && (
        <Notice tone="warning">People in {venueCity.name} won&apos;t see this, even though it happens there.</Notice>
      )}
      {online && level === "CITY" && <p className="text-caption">Online items usually reach more people at National or Worldwide level.</p>}
      {farRequired && (
        <ChoiceField
          name="farDeclaration"
          label={`How do you serve ${chosenName ?? "this city"}?`}
          required
          options={(Object.keys(FAR_CITY_LABEL) as (keyof typeof FAR_CITY_LABEL)[]).map((k) => ({ value: k, label: FAR_CITY_LABEL[k] }))}
          hint="This city is far from where it happens, so the card and page will show how you serve it."
        />
      )}
    </div>
  );
}
