"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Select, Tabs } from "@/components/ui";
import { useMocks } from "@/config/env";
import { AddPlace } from "@/features/places/components/add-place";
import { useCountries } from "@/features/places/hooks/use-places";
import { CitiesTab } from "@/features/places/components/cities-tab";
import { RegionsTab } from "@/features/places/components/regions-tab";
import { AreasTab } from "@/features/places/components/areas-tab";
import { UpdateReportTab } from "@/features/places/components/update-report-tab";

type Tab = "cities" | "regions" | "areas" | "report";

export default function PlacesPage() {
  const [country, setCountry] = useState("");
  const [tab, setTab] = useState<Tab>("cities");
  const countries = useCountries();
  return (
    <RequirePermission permission="places.manage">
      <PageHeader
        title="Places"
        description="The geo database. Every edit shows how many records it affects and asks to confirm, and is logged."
        actions={
          <div className="flex flex-wrap items-center gap-3">
          {!useMocks && <AddPlace kind="country" />}
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">Country</span>
            <Select value={country} onChange={(e) => setCountry(e.target.value)} className="w-56" disabled={countries.isPending}>
              <option value="" disabled>{countries.isPending ? "Loading countries…" : "Choose a country"}</option>
              {countries.data?.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </Select>
          </label>
          </div>
        }
      />
      <Tabs<Tab>
        className="mb-5"
        value={tab}
        onChange={setTab}
        // NO BACKEND YET: the GeoNames update report exists only in mock mode.
        items={[{ value: "cities", label: "Cities" }, { value: "regions", label: "Regions" }, { value: "areas", label: "Areas" }, ...(useMocks ? [{ value: "report" as const, label: "Update report" }] : [])]}
      />
      {countries.isError && <p className="mb-4 text-sm text-danger">Could not load countries. <button type="button" className="underline" onClick={() => countries.refetch()}>Try again</button></p>}
      {!country && <p className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center text-meta">Choose a country to manage its cities, regions and areas.</p>}
      {country && tab === "cities" && <CitiesTab country={country} />}
      {country && tab === "regions" && <RegionsTab country={country} />}
      {country && tab === "areas" && <AreasTab country={country} />}
      {country && tab === "report" && <UpdateReportTab country={country} />}
    </RequirePermission>
  );
}
