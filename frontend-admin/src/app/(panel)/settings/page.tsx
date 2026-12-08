"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { RequirePermission } from "@/components/auth/require-permission";
import { Notice, Tabs, type TabItem } from "@/components/ui";
import { usePermissions } from "@/hooks/use-permission";
import { SettingsTable } from "@/features/settings/components/settings-table";
import { TemplatesPanel } from "@/features/settings/components/templates-panel";
import { LegalPanel } from "@/features/settings/components/legal-panel";
import { StorePricesPanel } from "@/features/settings/components/store-prices-panel";
import { ReasonListsPanel } from "@/features/settings/components/reason-lists-panel";

type Tab = "settings" | "affiliates" | "prices" | "reasons" | "templates" | "legal";
const TABS: Tab[] = ["settings", "affiliates", "prices", "reasons", "templates", "legal"];

function SettingsScreen() {
  const held = usePermissions();
  const router = useRouter();
  const params = useSearchParams();
  const items: TabItem<Tab>[] = [
    ...(held.includes("settings.read") || held.includes("settings.manage") ? [{ value: "settings" as const, label: "Settings" }, { value: "affiliates" as const, label: "Affiliates" }, { value: "prices" as const, label: "Store prices" }] : []),
    ...(held.includes("settings.manage") ? [{ value: "reasons" as const, label: "Reason lists" }, { value: "templates" as const, label: "Templates" }, { value: "legal" as const, label: "Legal pages" }] : []),
  ];
  const requested = params.get("tab") as Tab | null;
  const active: Tab = requested && TABS.includes(requested) && items.some((i) => i.value === requested) ? requested : items[0]?.value ?? "settings";
  const setTab = (t: Tab) => router.replace(`/settings?tab=${t}`, { scroll: false });

  return (
    <>
      <PageHeader title="Platform Settings" description="Every named setting, versioned. A change applies to new evaluations only; restoring an old version creates a new one." />
      <Tabs<Tab> className="mb-5" value={active} onChange={setTab} items={items} />
      {active === "settings" && (
        <div className="space-y-4">
          <Notice tone="info">
            The five content lists (banned words, regulated products, domains, “not a product”, synonyms) open in their own editors under{" "}
            <Link href="/lists" className="font-medium underline">Lists</Link>. Search rebuild, cache, rate-limit overrides and map keys are under{" "}
            <Link href="/system" className="font-medium underline">Search &amp; maps</Link>.
          </Notice>
          <SettingsTable />
        </div>
      )}
      {active === "affiliates" && (
        <div className="space-y-4">
          <Notice tone="info">Every setting of the affiliate programme. Each change is logged as a new version.</Notice>
          <SettingsTable scope="affiliates" />
        </div>
      )}
      {active === "prices" && <StorePricesPanel />}
      {active === "reasons" && <ReasonListsPanel />}
      {active === "templates" && <TemplatesPanel />}
      {active === "legal" && <LegalPanel />}
    </>
  );
}

export default function PlatformSettingsPage() {
  return (
    <RequirePermission anyOf={["settings.read", "settings.manage"]}>
      <Suspense>
        <SettingsScreen />
      </Suspense>
    </RequirePermission>
  );
}
