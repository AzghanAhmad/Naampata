"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Button, Notice, Skeleton } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import type { LatLng } from "@/components/maps/pin-picker";
import { businessService } from "@/services/business.service";
import type { ListingAddress } from "@/types/listing";
import { OTHER } from "@/constants/places";
import { useCityContext } from "../hooks/use-business";

const PinPicker = dynamic(() => import("@/components/maps/pin-picker"), { ssr: false, loading: () => <Skeleton className="h-80 rounded-2xl" /> });

export type PinCity = { id: string; name: string; timezone?: string };

/** BL 4.5.14 wording, identical on every platform. */
export const MAP_FAILED = "We can't load the map right now. Your listing can go live — add your exact location later from your dashboard.";

/**
 * BL Step 5 screen: opens on the chosen city (BL 4.5.4), counts the open against PIN_MAP_LOADS_PER_DAY (ML 6.10),
 * and checks the pin on the server before saving (BL 4.5.13, 4.21.3 Step 5). `onSkip` lets the wizard go on
 * without a pin when the map fails (BL 4.5.14).
 */
export function PinSection({
  address,
  onSave,
  saving,
  onSkip,
  onRemove,
}: {
  address: Partial<ListingAddress>;
  onSave: (pin: LatLng, city?: PinCity) => void;
  saving?: boolean;
  onSkip?: () => void;
  onRemove?: () => void;
}) {
  const typedPlace = address.countryCode === OTHER || address.cityId === OTHER;
  const city = useCityContext(typedPlace ? undefined : address.cityId);
  const [gate, setGate] = useState<"checking" | "open" | string>("checking");
  const [checkMsg, setCheckMsg] = useState<string | null>(null);
  const [cityChoice, setCityChoice] = useState<{ pin: LatLng; cities: PinCity[] } | null>(null);
  const [checking, setChecking] = useState(false);
  const text = [address.street, address.area, address.cityName, address.countryName].filter(Boolean).join(", ") || "No address yet";

  useEffect(() => {
    let live = true;
    businessService.openPinMap().then(
      () => live && setGate("open"),
      (e) => live && setGate(errorMessage(e)),
    );
    return () => { live = false; };
  }, []);

  async function check(pin: LatLng) {
    setCheckMsg(null);
    setCityChoice(null);
    if (!navigator.onLine) return setCheckMsg("Checking your pin needs internet. We'll check it as soon as you're back online.");
    // A typed-in country or city has no stored boundary to check against (BL 4.5.13); the API checks land and country.
    if (!address.countryCode || !address.cityId || typedPlace) return onSave(pin);
    setChecking(true);
    try {
      const r = await businessService.checkPin(pin, address.countryCode, address.cityId);
      if (r.ok) return onSave(pin);
      if (r.code === "WATER") setCheckMsg("The pin looks like it's in water. Please move it to your location.");
      else if (r.code === "COUNTRY") setCheckMsg(`The pin must be inside ${r.countryName}.`);
      else setCityChoice({ pin, cities: r.cities });
    } catch {
      setCheckMsg("Checking your pin needs internet. We'll check it as soon as you're back online.");
    } finally {
      setChecking(false);
    }
  }

  const skip = onSkip && <Button variant="outline" onClick={onSkip}>Continue without a pin</Button>;
  if (gate === "checking" || city.isLoading) return <Skeleton className="h-80 rounded-2xl" />;
  if (gate !== "open") {
    // TODO(spec): BL is silent on whether the wizard may skip the pin when the daily map limit is reached; treated like a map failure.
    return (
      <div className="space-y-3">
        <Notice tone="warning">{gate}</Notice>
        {skip}
      </div>
    );
  }

  const center = address.pin ?? (city.data ? { lat: city.data.lat, lng: city.data.lng } : { lat: 20, lng: 0 });
  return (
    <div className="space-y-3">
      <PinPicker
        center={center}
        initial={address.pin}
        addressText={text}
        onSave={check}
        saving={saving || checking}
        fallback={(retry) => (
          <div className="space-y-3">
            <Notice tone="warning">{MAP_FAILED}</Notice>
            <div className="flex flex-wrap gap-2">
              {skip}
              <Button variant="ghost" onClick={retry}>Try the map again</Button>
            </div>
          </div>
        )}
      />
      {checkMsg && <p role="alert" className="text-sm font-medium text-danger">{checkMsg}</p>}
      {cityChoice && (
        <div role="alert" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
          <p className="font-medium text-amber-900">Your pin is not in {address.cityName}. Pick your city:</p>
          <div className="flex flex-wrap gap-2">
            {cityChoice.cities.map((c) => (
              <Button key={c.id} size="sm" variant="outline" onClick={() => { onSave(cityChoice.pin, c); setCityChoice(null); }}>{c.name}</Button>
            ))}
          </div>
        </div>
      )}
      {onRemove && <Button variant="ghost" size="sm" onClick={onRemove}>Remove pin</Button>}
    </div>
  );
}
