"use client";

import { useEffect, useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { Button, Checkbox, Field, Input, Radio, Select } from "@/components/ui";
import { CUSTOM_PLACE_MAX, OTHER, OTHER_LABEL } from "@/constants/places";
import { LIMITS, LISTING_EXTRA_LIMITS } from "@/constants/limits";
import { businessService } from "@/services/business.service";
import type { OperatingMode } from "@/types/listing";
import { AREA_SEPARATORS, addressSchema, makeServiceAreaSchema, type AddressValues, type ServiceAreaValues, serviceAreaIsWider } from "../schemas/listing.schema";
import { useCountries, usePlaces } from "../hooks/use-business";
import { canToggleStreet } from "../lib/listing-helpers";
import { CheckboxGroup } from "../components/primitives";
import { FormActions, type StepFormProps } from "./form-kit";

const L = LIMITS.listing;
const ONE_AREA = "Please enter one area only.";

/**
 * BL 4.4.11–4.4.12: one area only (separators refused with the message) and up to 5 stored areas of
 * the chosen city suggested after 2 characters. Free typing always works.
 */
function AreaInput({ cityId, value, onChange, error }: { cityId: string; value: string; onChange: (v: string) => void; error?: string }) {
  const [refused, setRefused] = useState(false);
  const [focused, setFocused] = useState(false);
  const term = value.trim();
  const enabled = !!cityId && cityId !== OTHER && term.length >= LISTING_EXTRA_LIMITS.areaSuggestAfterChars;
  const suggestions = useQuery({ queryKey: ["business", "areas", cityId, term.toLowerCase()], queryFn: () => businessService.areaSuggestions(cityId, term), enabled });
  const list = (suggestions.data ?? []).filter((s) => s.toLowerCase() !== term.toLowerCase());
  return (
    <Field label="Area" htmlFor="area" hint="Your area or neighbourhood, e.g. Downtown." error={refused ? ONE_AREA : error} count={{ value: value.length, max: L.area }}>
      <div className="relative">
        <Input
          id="area"
          maxLength={L.area}
          autoComplete="off"
          invalid={refused || !!error}
          value={value}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          onChange={(e) => {
            const v = e.target.value;
            if (AREA_SEPARATORS.test(v)) return setRefused(true);
            setRefused(false);
            onChange(v);
          }}
        />
        {focused && enabled && list.length > 0 && (
          <ul role="listbox" aria-label="Area suggestions" className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-line bg-surface shadow-raised">
            {list.map((s) => (
              <li key={s}>
                <button type="button" role="option" aria-selected={false} className="w-full px-3 py-2 text-left text-sm hover:bg-canvas" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(s); setFocused(false); }}>{s}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Field>
  );
}

export function AddressForm({ defaults, onSubmit, busy, actions, modes }: StepFormProps<AddressValues> & { modes: OperatingMode[] }) {
  const { control, register, handleSubmit, watch, setValue, formState: { errors } } = useForm<AddressValues>({ resolver: zodResolver(addressSchema), defaultValues: defaults });
  const country = watch("countryCode");
  const cityId = watch("cityId");
  const countries = useCountries();
  const places = usePlaces(country);
  const homeBased = modes.includes("HOME_BASED") && !modes.includes("PHYSICAL");
  const neverShown = homeBased || (modes.length > 0 && modes.every((m) => m === "ONLINE"));
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Country" htmlFor="countryCode" required error={errors.countryCode?.message}>
          <Select id="countryCode" invalid={!!errors.countryCode} {...register("countryCode", { onChange: (e) => { setValue("cityId", ""); setValue("cityName", ""); setValue("area", ""); setValue("customCity", ""); setValue("countryName", countries.data?.find((c) => c.code === e.target.value)?.name ?? ""); } })}>
            <option value="">Choose your country</option>
            {countries.data?.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            <option value={OTHER}>{OTHER_LABEL.country}</option>
          </Select>
        </Field>
        {country === OTHER ? (
          <Field label="Your country" htmlFor="customCountry" required error={errors.customCountry?.message}>
            <Input id="customCountry" maxLength={CUSTOM_PLACE_MAX} placeholder="Type your country" invalid={!!errors.customCountry} {...register("customCountry")} />
          </Field>
        ) : (
        <Field label="City" htmlFor="cityId" required error={errors.cityId?.message} hint="Your state or region comes with the city.">
          {/* TODO(spec): BL 4.4.1 asks for a searchable dropdown with place aliases (Rulebook 4.4.7.1); needs the geo search API. */}
          <Select
            id="cityId"
            invalid={!!errors.cityId}
            disabled={!country || places.isPending}
            {...register("cityId", {
              // BL 13.105: an area belongs to one city, so changing city clears it.
              onChange: (e) => { setValue("cityName", places.data?.cities.find((c) => c.id === e.target.value)?.name ?? ""); setValue("area", ""); },
            })}
          >
            <option value="">{places.isPending && country ? "Loading cities…" : "Choose your city"}</option>
            {places.data?.cities.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.region}</option>)}
            {country && <option value={OTHER}>{OTHER_LABEL.city}</option>}
          </Select>
        </Field>
        )}
      </div>
      {(country === OTHER || cityId === OTHER) && (
        <Field label="Your city" htmlFor="customCity" required error={errors.customCity?.message}>
          <Input id="customCity" maxLength={CUSTOM_PLACE_MAX} placeholder="Type your city" invalid={!!errors.customCity} {...register("customCity")} />
        </Field>
      )}
      <Controller control={control} name="area" render={({ field }) => <AreaInput cityId={cityId} value={field.value ?? ""} onChange={field.onChange} error={errors.area?.message} />} />
      <Field label="Street address" htmlFor="street" hint={neverShown ? "Never shown publicly for your business type." : undefined} count={{ value: watch("street")?.length ?? 0, max: L.street }}>
        <Input id="street" maxLength={L.street} {...register("street")} />
      </Field>
      <Field label="Landmark / extra info" htmlFor="landmark" hint="Floor, building name, or nearest landmark." count={{ value: watch("landmark")?.length ?? 0, max: L.landmark }}>
        <Input id="landmark" maxLength={L.landmark} {...register("landmark")} />
      </Field>
      {canToggleStreet(modes) && <Checkbox id="showStreetPublicly" label="Show street address publicly" description="Off by default." {...register("showStreetPublicly")} />}
      <FormActions busy={busy} actions={actions} />
    </form>
  );
}

const AREAS: { value: Exclude<ServiceAreaValues["kind"], "">; label: string; hint: string }[] = [
  { value: "CITY", label: "City", hint: "Any one city" },
  { value: "REGIONAL", label: "Regional", hint: "Any one region, state or province" },
  { value: "NATIONAL", label: "National", hint: "Any one country" },
  { value: "INTERNATIONAL", label: "International", hint: "Chosen countries, or worldwide" },
];
const DECL = [
  { value: "DELIVERY" as const, label: "Delivery" },
  { value: "ONLINE" as const, label: "Online" },
  { value: "ON_SITE" as const, label: "On-site at the customer" },
];

/**
 * BL Step 6: exactly one service area; City/Regional/National name one place (default the business's own),
 * and a declaration is required whenever the area is wider than the business's own city (BL 4.6.9).
 */
export function ServiceAreaForm({ defaults, onSubmit, busy, actions, ownCityId }: StepFormProps<ServiceAreaValues> & { ownCityId: string }) {
  const ownCustom = defaults.cityCustom ?? "";
  const schema = useMemo(() => makeServiceAreaSchema(ownCityId, ownCustom), [ownCityId, ownCustom]);
  const [customInput, setCustomInput] = useState("");
  const { control, register, handleSubmit, watch, setValue, formState: { errors } } = useForm<ServiceAreaValues>({ resolver: zodResolver(schema), defaultValues: defaults });
  const countries = useCountries();
  const kind = watch("kind");
  const worldwide = watch("worldwide");
  const cityCountry = watch("cityCountry");
  const regionCountry = watch("regionCountry");
  const cityId = watch("cityId");
  const cityPlaces = usePlaces(cityCountry);
  const regionPlaces = usePlaces(regionCountry);
  const wider = !!kind && serviceAreaIsWider({ kind, cityId, cityCountry, cityCustom: watch("cityCustom") }, ownCityId, ownCustom);

  useEffect(() => {
    // BL 4.6.3: Regional defaults to the business's own first-level division.
    if (kind === "REGIONAL" && !watch("regionId") && regionPlaces.data) {
      const own = cityPlaces.data?.cities.find((c) => c.id === ownCityId)?.region;
      const r = regionPlaces.data.regions.find((x) => x.name === own);
      if (r) { setValue("regionId", r.id); setValue("regionName", r.name); }
    }
  }, [kind, regionPlaces.data, cityPlaces.data, ownCityId, setValue, watch]);

  const err = (m?: string) => (m ? <p role="alert" className="text-xs font-medium text-danger">{m}</p> : null);
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <fieldset className="grid gap-2 sm:grid-cols-2">
        <legend className="mb-2 text-label">Where do you serve customers?</legend>
        {AREAS.map((a) => (
          <div key={a.value} className="rounded-xl border border-line px-4 py-3">
            <Radio value={a.value} label={<span><span className="font-medium">{a.label}</span> <span className="text-muted">· {a.hint}</span></span>} {...register("kind")} />
          </div>
        ))}
      </fieldset>
      {err(errors.kind?.message)}

      {kind === "CITY" && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Country" htmlFor="sa-city-country">
              <Select id="sa-city-country" {...register("cityCountry", { onChange: () => { setValue("cityId", ""); setValue("cityName", ""); setValue("cityCustom", ""); } })}>
                {countries.data?.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                <option value={OTHER}>{OTHER_LABEL.country}</option>
              </Select>
            </Field>
            {cityCountry === OTHER ? (
              <Field label="Country you serve" htmlFor="sa-city-ccountry" required error={errors.cityCustomCountry?.message}>
                <Input id="sa-city-ccountry" maxLength={CUSTOM_PLACE_MAX} placeholder="Type the country" invalid={!!errors.cityCustomCountry} {...register("cityCustomCountry")} />
              </Field>
            ) : (
              <Field label="City you serve" htmlFor="sa-city" error={errors.cityId?.message}>
                <Select id="sa-city" invalid={!!errors.cityId} {...register("cityId", { onChange: (e) => setValue("cityName", cityPlaces.data?.cities.find((c) => c.id === e.target.value)?.name ?? "") })}>
                  <option value="">Choose a city</option>
                  {cityPlaces.data?.cities.map((c) => <option key={c.id} value={c.id}>{c.name} · {c.region}</option>)}
                  <option value={OTHER}>{OTHER_LABEL.city}</option>
                </Select>
              </Field>
            )}
          </div>
          {(cityCountry === OTHER || cityId === OTHER) && (
            <Field label="City you serve" htmlFor="sa-city-custom" required error={errors.cityCustom?.message}>
              <Input id="sa-city-custom" maxLength={CUSTOM_PLACE_MAX} placeholder="Type the city" invalid={!!errors.cityCustom} {...register("cityCustom")} />
            </Field>
          )}
        </div>
      )}
      {kind === "REGIONAL" && (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Country" htmlFor="sa-region-country">
              <Select id="sa-region-country" {...register("regionCountry", { onChange: () => { setValue("regionId", ""); setValue("regionName", ""); setValue("regionCustom", ""); } })}>
                {countries.data?.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                <option value={OTHER}>{OTHER_LABEL.country}</option>
              </Select>
            </Field>
            {regionCountry === OTHER ? (
              <Field label="Country you serve" htmlFor="sa-region-ccountry" required error={errors.regionCustomCountry?.message}>
                <Input id="sa-region-ccountry" maxLength={CUSTOM_PLACE_MAX} placeholder="Type the country" invalid={!!errors.regionCustomCountry} {...register("regionCustomCountry")} />
              </Field>
            ) : (
              <Field label="Region you serve" htmlFor="sa-region" error={errors.regionId?.message}>
                <Select id="sa-region" invalid={!!errors.regionId} {...register("regionId", { onChange: (e) => setValue("regionName", regionPlaces.data?.regions.find((r) => r.id === e.target.value)?.name ?? "") })}>
                  <option value="">Choose a region</option>
                  {regionPlaces.data?.regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  <option value={OTHER}>{OTHER_LABEL.region}</option>
                </Select>
              </Field>
            )}
          </div>
          {(regionCountry === OTHER || watch("regionId") === OTHER) && (
            <Field label="Region you serve" htmlFor="sa-region-custom" required error={errors.regionCustom?.message}>
              <Input id="sa-region-custom" maxLength={CUSTOM_PLACE_MAX} placeholder="Type the region, state or province" invalid={!!errors.regionCustom} {...register("regionCustom")} />
            </Field>
          )}
        </div>
      )}
      {kind === "NATIONAL" && (
        <div className="space-y-3">
          <Field label="Country you serve" htmlFor="sa-national" error={errors.nationalCode?.message}>
            <Select id="sa-national" invalid={!!errors.nationalCode} {...register("nationalCode")}>
              <option value="">Choose a country</option>
              {countries.data?.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
              <option value={OTHER}>{OTHER_LABEL.country}</option>
            </Select>
          </Field>
          {watch("nationalCode") === OTHER && (
            <Field label="Your country" htmlFor="sa-national-custom" required error={errors.nationalCustom?.message}>
              <Input id="sa-national-custom" maxLength={CUSTOM_PLACE_MAX} placeholder="Type the country" invalid={!!errors.nationalCustom} {...register("nationalCustom")} />
            </Field>
          )}
        </div>
      )}
      {kind === "INTERNATIONAL" && (
        <div className="space-y-3">
          <Checkbox id="worldwide" label="Worldwide" {...register("worldwide")} />
          {!worldwide && (
            <>
              <Controller control={control} name="countries" render={({ field }) => (
                <CheckboxGroup
                  name="Countries"
                  options={countries.data?.map((c) => c.name) ?? []}
                  value={field.value.map((code) => countries.data?.find((c) => c.code === code)?.name ?? code)}
                  onChange={(names) => field.onChange(names.map((n) => countries.data?.find((c) => c.name === n)?.code ?? n))}
                />
              )} />
              <Controller control={control} name="customCountries" render={({ field }) => {
                const list = field.value ?? [];
                const add = () => {
                  const t = customInput.trim();
                  if (!t || list.some((x) => x.toLowerCase() === t.toLowerCase())) return;
                  field.onChange([...list, t]);
                  setCustomInput("");
                };
                return (
                  <div className="space-y-2">
                    <p className="text-label">Other countries</p>
                    <div className="flex gap-2">
                      <Input
                        aria-label="Type another country"
                        placeholder="A country not listed above"
                        maxLength={CUSTOM_PLACE_MAX}
                        value={customInput}
                        onChange={(e) => setCustomInput(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
                      />
                      <Button variant="outline" onClick={add} disabled={!customInput.trim()}>Add</Button>
                    </div>
                    {list.length > 0 && (
                      <ul className="flex flex-wrap gap-2">
                        {list.map((c) => (
                          <li key={c} className="flex items-center gap-1.5 rounded-full bg-navy-50 py-1 pr-2 pl-3 text-sm">
                            {c}
                            <button type="button" aria-label={`Remove ${c}`} className="rounded-full px-1 text-muted hover:text-ink" onClick={() => field.onChange(list.filter((x) => x !== c))}>×</button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              }} />
            </>
          )}
          {err(errors.countries?.message)}
        </div>
      )}
      {wider && (
        <div className="space-y-2">
          <p className="text-label">How do you serve these places?</p>
          <Controller control={control} name="declaration" render={({ field }) => (
            <CheckboxGroup
              name="Declaration"
              options={DECL.map((d) => d.label)}
              value={DECL.filter((d) => field.value.includes(d.value)).map((d) => d.label)}
              onChange={(labels) => field.onChange(DECL.filter((d) => labels.includes(d.label)).map((d) => d.value))}
            />
          )} />
          {err(errors.declaration?.message)}
          <p className="text-caption">A branch in another place is its own listing, on its own account.</p>
        </div>
      )}
      <FormActions busy={busy} actions={actions} />
    </form>
  );
}
