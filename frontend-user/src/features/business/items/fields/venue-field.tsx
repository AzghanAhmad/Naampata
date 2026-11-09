"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useFormContext } from "react-hook-form";
import { MapPin } from "lucide-react";
import { Button, ConfirmDialog, Field, Input, Notice, Radio, Select, Skeleton } from "@/components/ui";
import { LIMITS } from "@/constants/limits";
import { businessService, type OwnerListing } from "@/services/business.service";
import { itemService } from "@/services/item.service";
import { errorMessage } from "@/lib/api-client";
import type { LatLng } from "@/types/item";
import type { ItemValues } from "../../schemas/item.schema";
import { AUCTION_LIMITS } from "../../schemas/item.schema";
import { useCityInfo, useCountries, usePlaces } from "../use-items";
import { TextField, useErr } from "./field-utils";

const PinPicker = dynamic(() => import("@/components/maps/pin-picker"), { ssr: false, loading: () => <Skeleton className="h-80 rounded-2xl" /> });

/** Map start when the city table has no centre yet. */
const FALLBACK_CENTER: LatLng = { lat: 20, lng: 0 };

function AreaInput({ cityId }: { cityId: string }) {
  const { register, watch } = useFormContext<ItemValues>();
  const area = watch("venue.area");
  const [suggestions, setSuggestions] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    if (!cityId || area.trim().length < 2) { setSuggestions([]); return; }
    itemService.areaSuggestions(cityId, area).then((s) => live && setSuggestions(s));
    return () => { live = false; };
  }, [cityId, area]);
  return (
    <Field label="Area (optional)" htmlFor="venue-area" count={{ value: area.length, max: LIMITS.listing.area }} hint="One area of the city, such as a neighborhood.">
      <Input id="venue-area" list="venue-area-options" maxLength={LIMITS.listing.area} disabled={!cityId} {...register("venue.area")} />
      <datalist id="venue-area-options">{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
    </Field>
  );
}

/** AU 4.1 field 7 "Somewhere else": venue name, Rule 4.4.6 address, optional Area (AU 4.1.7) and a tested pin. */
function ElsewhereVenue({ noun }: { noun: string }) {
  const { watch, setValue, trigger } = useFormContext<ItemValues>();
  const err = useErr();
  const venue = watch("venue");
  const countries = useCountries();
  const places = usePlaces(venue.countryCode || undefined);
  const city = useCityInfo(venue.cityId || undefined);
  const [mapOpen, setMapOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [pinMsg, setPinMsg] = useState<{ text: string; cities: { id: string; name: string }[] } | null>(null);
  const [areaAsk, setAreaAsk] = useState<string[] | null>(null);
  const [pickAnother, setPickAnother] = useState(false);

  const set = <K extends keyof ItemValues["venue"]>(k: K, v: ItemValues["venue"][K]) => setValue(`venue.${k}` as const, v as never, { shouldDirty: true });

  // Rule 4.4.14.5: an area is checked only when the venue pin is within 3 km of its centre.
  useEffect(() => {
    let live = true;
    if (!venue.pin || !venue.cityId || !venue.area.trim()) { set("areaChecked", false); return; }
    itemService.nearbyAreas(venue.cityId, venue.pin).then((near) => live && set("areaChecked", near.some((n) => n.toLowerCase() === venue.area.trim().toLowerCase())));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venue.pin, venue.cityId, venue.area]);

  async function checkPin(pin: LatLng, cityId: string) {
    setChecking(true);
    setPinMsg(null);
    try {
      const res = await itemService.checkVenuePin({ pin, countryCode: venue.countryCode, cityId });
      if (res.ok) {
        set("pinOk", true);
        setMapOpen(false);
        // Rule 4.4.14.4: right after a venue pin is saved, ask about a nearby area once.
        if (!venue.area.trim()) {
          const near = await itemService.nearbyAreas(cityId, pin);
          if (near.length) setAreaAsk(near);
        }
      } else {
        set("pinOk", false);
        setPinMsg({ text: res.message, cities: res.cities });
      }
    } catch (e) {
      setPinMsg({ text: errorMessage(e), cities: [] });
    } finally {
      setChecking(false);
      void trigger("venue.pin");
    }
  }

  async function openMap() {
    try {
      await businessService.openPinMap(); // ML 6.10 daily map-load limit, enforced by the server
      setMapOpen(true);
    } catch (e) {
      setPinMsg({ text: errorMessage(e), cities: [] });
    }
  }

  function pickCity(id: string) {
    const c = places.data?.cities.find((x) => x.id === id);
    set("cityId", id);
    set("cityName", c?.name ?? "");
    set("region", c?.region ?? "");
    set("area", ""); // Rule 4.4.14.3: changing the city clears the area
    set("pinOk", false);
    setAreaAsk(null);
    if (venue.pin && id) void checkPin(venue.pin, id);
  }

  const address = [venue.street, venue.area, venue.cityName, venue.countryName].filter(Boolean).join(", ") || "No address yet";
  return (
    <div className="space-y-4 rounded-xl border border-line bg-canvas p-4">
      <TextField name="venue.name" label="Venue name" max={AUCTION_LIMITS.venueName} required />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Country" htmlFor="venue-country" required>
          <Select id="venue-country" value={venue.countryCode} onChange={(e) => {
            const c = countries.data?.find((x) => x.code === e.target.value);
            set("countryCode", e.target.value);
            set("countryName", c?.name ?? "");
            set("cityId", ""); set("cityName", ""); set("region", ""); set("area", ""); set("pin", null); set("pinOk", false);
          }}>
            <option value="">Choose a country</option>
            {countries.data?.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="City" htmlFor="venue-city" required error={err("venue.cityId")}>
          <Select id="venue-city" value={venue.cityId} disabled={!venue.countryCode} invalid={!!err("venue.cityId")} onChange={(e) => pickCity(e.target.value)}>
            <option value="">Choose a city</option>
            {/* Rule 4.11.4.6: every city row shows "City, Region". */}
            {places.data?.cities.map((c) => <option key={c.id} value={c.id}>{c.name}, {c.region}</option>)}
          </Select>
        </Field>
      </div>
      <TextField name="venue.street" label="Street address (optional)" max={LIMITS.listing.street} />
      <TextField name="venue.landmark" label="Landmark (optional)" max={LIMITS.listing.landmark} />
      <AreaInput cityId={venue.cityId} />

      <div className="space-y-2">
        <p className="text-label">Map pin<span className="ml-0.5 text-brand-600">*</span></p>
        {venue.pin && venue.pinOk && !mapOpen && (
          <p className="flex items-center gap-2 text-sm"><MapPin className="h-4 w-4 text-brand-600" aria-hidden />Pin saved at {venue.pin.lat.toFixed(5)}, {venue.pin.lng.toFixed(5)}</p>
        )}
        {!mapOpen && (
          <Button variant="outline" size="sm" disabled={!venue.cityId} onClick={openMap}>
            <MapPin className="h-4 w-4" />{venue.pin ? "Move the pin" : "Place the pin"}
          </Button>
        )}
        {!venue.cityId && <p className="text-caption">Pick the country and city first.</p>}
        {mapOpen && (
          <PinPicker
            center={city.data?.center ?? venue.pin ?? FALLBACK_CENTER}
            initial={venue.pin ?? undefined}
            addressText={address}
            saving={checking}
            onSave={(p) => { set("pin", p); void checkPin(p, venue.cityId); }}
          />
        )}
        {pinMsg && (
          <Notice tone="danger">
            <p>{pinMsg.text}</p>
            {pinMsg.cities.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {pinMsg.cities.map((c) => <Button key={c.id} size="sm" variant="outline" onClick={() => pickCity(c.id)}>{c.name}</Button>)}
              </div>
            )}
          </Notice>
        )}
        {err("venue.pin") && !pinMsg && <p role="alert" className="text-xs font-medium text-danger">{err("venue.pin")}</p>}
        {areaAsk && (
          <Notice tone="info" title={`Is this place in ${areaAsk[0]}?`}>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => { set("area", areaAsk[0]); setAreaAsk(null); }}>Yes</Button>
              <Button size="sm" variant="outline" onClick={() => setPickAnother(true)}>Pick another</Button>
            </div>
            {pickAnother && (
              <div className="mt-2 flex flex-wrap gap-2">
                {areaAsk.slice(1).map((a) => <Button key={a} size="sm" variant="ghost" onClick={() => { set("area", a); setAreaAsk(null); }}>{a}</Button>)}
                <span className="text-caption">Or type the area in the field above.</span>
              </div>
            )}
          </Notice>
        )}
      </div>
      <p className="text-caption">This is where the {noun} happens. Distance on cards uses this pin, never your listing&apos;s pin.</p>
    </div>
  );
}

/** AU 4.1 field 7. Online hides it and stores no venue (AU 4.1.3). */
export function VenueField({ listing, noun }: { listing: OwnerListing; noun: string }) {
  const { watch, setValue } = useFormContext<ItemValues>();
  const err = useErr();
  const [askHome, setAskHome] = useState(false);
  if (watch("delivery") === "ONLINE") return null;
  const mode = watch("venueMode");
  const hasPin = !!listing.address.pin;
  const homeBased = listing.operatingModes.includes("HOME_BASED");

  function choose(next: "LISTING_ADDRESS" | "ELSEWHERE") {
    if (next === "LISTING_ADDRESS" && homeBased) return setAskHome(true);
    setValue("venueMode", next, { shouldDirty: true, shouldValidate: true });
  }

  const a = listing.address;
  return (
    <div className="space-y-3">
      <fieldset className="space-y-2">
        <legend className="text-label">Venue<span className="ml-0.5 text-brand-600">*</span></legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {hasPin && <Radio name="venue-mode" value="LISTING_ADDRESS" label="At our address" checked={mode === "LISTING_ADDRESS"} onChange={() => choose("LISTING_ADDRESS")} />}
          <Radio name="venue-mode" value="ELSEWHERE" label="Somewhere else" checked={mode === "ELSEWHERE"} onChange={() => choose("ELSEWHERE")} />
        </div>
        {!hasPin && <p className="text-caption">Add a map pin to your profile to use your own address.</p>}
        {err("venueMode") && <p role="alert" className="text-xs font-medium text-danger">{err("venueMode")}</p>}
      </fieldset>
      {mode === "LISTING_ADDRESS" && (
        <Notice tone="info">
          {listing.name}, {[a.street, a.area, a.cityName, a.countryName].filter(Boolean).join(", ")}. These are copied onto the {noun} when you submit and kept until it ends, even if you later move.
        </Notice>
      )}
      {mode === "ELSEWHERE" && <ElsewhereVenue noun={noun} />}
      <ConfirmDialog
        open={askHome}
        onClose={() => setAskHome(false)}
        onConfirm={() => { setAskHome(false); setValue("venueMode", "LISTING_ADDRESS", { shouldDirty: true, shouldValidate: true }); }}
        title="Show your home address?"
        description={`This ${noun} will show your home address and exact location to everyone. Continue?`}
        confirmLabel="Continue"
      />
    </div>
  );
}
