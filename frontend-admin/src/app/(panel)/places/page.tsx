"use client";

import { useState } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Select, Tabs } from "@/components/ui";
import { COUNTRIES } from "@/constants/geo";
import { CitiesTab } from "@/features/places/components/cities-tab";
import { RegionsTab } from "@/features/places/components/regions-tab";
import { AreasTab } from "@/features/places/components/areas-tab";
import { UpdateReportTab } from "@/features/places/components/update-report-tab";

type Tab = "cities" | "regions" | "areas" | "report";

export default function PlacesPage() {
  const [country, setCountry] = useState("");
  const [tab, setTab] = useState<Tab>("cities");
  return (
    <RequirePermission permission="MANAGE_PLACES">
      <PageHeader
        title="Places"
        description="The geo database. Every edit shows how many records it affects and asks to confirm, and is logged."
        actions={
          <label className="flex items-center gap-2 text-sm">
            <span className="text-muted">Country</span>
            <Select value={country} onChange={(e) => setCountry(e.target.value)} className="w-56">
              <option value="" disabled>Choose a country</option>
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </Select>
          </label>
        }
      />
      <Tabs<Tab>
        className="mb-5"
        value={tab}
        onChange={setTab}
        items={[{ value: "cities", label: "Cities" }, { value: "regions", label: "Regions" }, { value: "areas", label: "Areas" }, { value: "report", label: "Update report" }]}
      />
      {!country && <p className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center text-meta">Choose a country to manage its cities, regions and areas.</p>}
      {country && tab === "cities" && <CitiesTab country={country} />}
      {country && tab === "regions" && <RegionsTab country={country} />}
      {country && tab === "areas" && <AreasTab country={country} />}
      {country && tab === "report" && <UpdateReportTab country={country} />}
    </RequirePermission>
  );
}
