"use client";

import { useMemo, useState } from "react";
import { History, Lock, Pencil } from "lucide-react";
import { Badge, Button, ButtonLink, DataTable, Select, type Column } from "@/components/ui";
import { usePermission } from "@/hooks/use-permission";
import { SearchBox } from "@/components/admin/search-box";
import { formatDateTime } from "@/lib/format";
import type { PlatformSetting, SettingGroup } from "@/types/setting";
import { useSettings } from "../hooks/use-settings";
import { EditSettingDialog } from "./edit-setting-dialog";
import { VersionDrawer } from "./version-drawer";

const GROUP_LABEL: Record<SettingGroup, string> = {
  shared: "Shared constant (7.8.1)",
  admin: "Admin setting (7.8.3)",
  fixed: "Fixed value (7.8.4)",
};

/** AP 4.9: name, current value, unit, who may change, last changed by and when, version, Restore-a-version. */
export function SettingsTable({ scope = "general" }: { scope?: "general" | "affiliates" }) {
  const query = useSettings();
  const canAffiliate = usePermission("MANAGE_AFFILIATE_SETTINGS");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<SettingGroup | "">("");
  const [editing, setEditing] = useState<string | null>(null);
  const [history, setHistory] = useState<string | null>(null);
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return query.data?.filter((s) => (scope === "affiliates") === s.key.startsWith("AFFILIATE_")).filter((s) => (!group || s.group === group) && (s.key.toLowerCase().includes(needle) || s.description.toLowerCase().includes(needle)));
  }, [query.data, q, group]);
  // Look up live data so dialogs reflect the newest version after a save.
  const editingSetting = query.data?.find((s) => s.key === editing);
  const historySetting = query.data?.find((s) => s.key === history);

  const columns: Column<PlatformSetting>[] = [
    {
      key: "name",
      header: "Name",
      primary: true,
      cell: (s) => (
        <div>
          <p className="flex flex-wrap items-center gap-1.5 font-mono text-[13px] font-medium">
            {s.key}
            {s.money && <Badge tone="warning">Money</Badge>}
            {s.group === "fixed" && <Badge tone="neutral"><Lock className="h-3 w-3" aria-hidden /> Fixed</Badge>}
          </p>
          <p className="text-caption">{s.description}</p>
          <p className="text-xs text-muted">{GROUP_LABEL[s.group]} · {s.source}</p>
        </div>
      ),
      sortValue: (s) => s.key,
    },
    { key: "value", header: "Current value", cell: (s) => (s.value === "" ? <span className="font-semibold text-amber-700">Not set</span> : <span className="font-semibold tabular-nums">{s.value}</span>) },
    { key: "unit", header: "Unit", cell: (s) => s.unit },
    { key: "who", header: "Who may change", cell: (s) => s.whoMayChange, hideable: true },
    { key: "changed", header: "Last changed", cell: (s) => (<div className="text-sm"><p>{s.lastChangedBy}</p><p className="text-caption">{formatDateTime(s.lastChangedAt)}</p></div>), hideable: true },
    { key: "version", header: "Version", cell: (s) => <span className="tabular-nums">v{s.version}</span> },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(s) => s.key}
        loading={query.isPending}
        error={query.isError}
        onRetry={() => query.refetch()}
        caption="Platform settings"
        empty={{ title: "No setting matches", description: "Search by the setting's name." }}
        toolbar={
          <div className="flex w-full flex-wrap items-center gap-2">
            <div className="min-w-60 flex-1">
              <SearchBox label="settings" value={q} onChange={setQ} placeholder="Search by name, e.g. APPEAL_TARGET_DAYS" />
            </div>
            <label className="w-56">
              <span className="sr-only">Rulebook table</span>
              <Select value={group} onChange={(e) => setGroup(e.target.value as SettingGroup | "")}>
                <option value="">All named values ({query.data?.length ?? "…"})</option>
                <option value="shared">Shared constants (7.8.1)</option>
                <option value="admin">Admin settings (7.8.3)</option>
                <option value="fixed">Fixed values (7.8.4)</option>
              </Select>
            </label>
          </div>
        }
        rowActions={(s) =>
          s.group === "fixed" ? (
            <span className="text-caption">Needs a release</span>
          ) : s.key.startsWith("AFFILIATE_") && !canAffiliate ? (
            <span className="text-caption">Super Admin only</span>
          ) : (
            <div className="flex justify-end gap-1.5">
              <Button size="sm" variant="ghost" onClick={() => setHistory(s.key)} aria-label={`Restore a version of ${s.key}`}>
                <History className="h-4 w-4" /> <span className="hidden xl:inline">Restore a version</span>
              </Button>
              {s.editorHref ? (
                <ButtonLink href={s.editorHref} size="sm" variant="outline">
                  <Pencil className="h-4 w-4" /> Open editor
                </ButtonLink>
              ) : (
                <Button size="sm" variant="outline" onClick={() => setEditing(s.key)} aria-label={`Change ${s.key}`}>
                  <Pencil className="h-4 w-4" /> Change
                </Button>
              )}
            </div>
          )
        }
      />
      {editingSetting && <EditSettingDialog setting={editingSetting} onClose={() => setEditing(null)} />}
      {historySetting && <VersionDrawer setting={historySetting} onClose={() => setHistory(null)} />}
    </>
  );
}
