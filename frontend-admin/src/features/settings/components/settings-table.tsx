"use client";

import { useMemo, useState } from "react";
import { History, Pencil } from "lucide-react";
import { Badge, Button, ButtonLink, DataTable, Select, type Column } from "@/components/ui";
import { usePermission } from "@/hooks/use-permission";
import { useDebounced } from "@/hooks/use-debounced";
import { SearchBox } from "@/components/admin/search-box";
import { formatDateTime } from "@/lib/format";
import type { PlatformSetting } from "@/types/setting";
import { useSettings } from "../hooks/use-settings";
import { EditSettingDialog } from "./edit-setting-dialog";
import { VersionDrawer } from "./version-drawer";

const AFFILIATES_GROUP = "affiliates";

const groupLabel = (g: string) => g.charAt(0).toUpperCase() + g.slice(1);

/** AP 4.9: name, current value, unit, last changed, version, Restore-a-version. Search and group are filtered by the API. */
export function SettingsTable({ scope = "general" }: { scope?: "general" | "affiliates" }) {
  const canManage = usePermission("settings.manage");
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [history, setHistory] = useState<string | null>(null);
  const search = useDebounced(q);
  const query = useSettings({ search, group: scope === "affiliates" ? AFFILIATES_GROUP : group });
  // The unfiltered list gives the group names and lets the dialogs show the newest saved version.
  const everything = useSettings({});
  const groups = useMemo(() => [...new Set((everything.data ?? []).map((s) => s.group))].filter((g) => g !== AFFILIATES_GROUP).sort(), [everything.data]);
  const rows = scope === "general" ? query.data?.filter((s) => s.group !== AFFILIATES_GROUP) : query.data;
  const editingSetting = everything.data?.find((s) => s.key === editing);
  const historySetting = everything.data?.find((s) => s.key === history);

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
            {s.isDefault && <Badge tone="neutral">Launch value</Badge>}
          </p>
          <p className="text-caption">{s.description}</p>
          <p className="text-xs text-muted">{groupLabel(s.group)}</p>
        </div>
      ),
      sortValue: (s) => s.key,
    },
    { key: "value", header: "Current value", cell: (s) => (s.value === "" ? <span className="font-semibold text-amber-700">Not set</span> : <span className="font-semibold tabular-nums">{s.value}</span>) },
    { key: "unit", header: "Unit", cell: (s) => s.unit },
    { key: "changed", header: "Last changed", cell: (s) => (s.lastChangedAt ? <span className="text-sm">{formatDateTime(s.lastChangedAt)}</span> : <span className="text-caption">Never</span>), hideable: true },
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
            {scope === "general" && (
              <label className="w-56">
                <span className="sr-only">Group</span>
                <Select value={group} onChange={(e) => setGroup(e.target.value)}>
                  <option value="">All groups</option>
                  {groups.map((g) => <option key={g} value={g}>{groupLabel(g)}</option>)}
                </Select>
              </label>
            )}
          </div>
        }
        rowActions={(s) =>
          !canManage ? (
            <span className="text-caption">Needs settings.manage</span>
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
