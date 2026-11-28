"use client";

import { useState } from "react";
import { Badge, Button, ConfirmDialog, Drawer, ErrorState, Skeleton } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import type { PlatformSetting } from "@/types/setting";
import { useRestoreSetting, useSettingDetail } from "../hooks/use-settings";

/** AP 5.5: restoring creates a NEW version with the old value; history is never rewound. The history is loaded from the API when the drawer opens. */
export function VersionDrawer({ setting, onClose }: { setting: PlatformSetting; onClose: () => void }) {
  const [target, setTarget] = useState<number | null>(null);
  const detail = useSettingDetail(setting.key);
  const restore = useRestoreSetting(() => setTarget(null));
  const versions = detail.data?.versions ?? [];
  const current = detail.data?.version ?? setting.version;
  const chosen = versions.find((v) => v.version === target);
  return (
    <Drawer open onClose={onClose} title={setting.key} description="Version history">
      {detail.isPending ? (
        <div className="space-y-3"><Skeleton className="h-16 w-full rounded-xl" /><Skeleton className="h-16 w-full rounded-xl" /></div>
      ) : detail.isError ? (
        <ErrorState description={errorMessage(detail.error)} onRetry={() => detail.refetch()} />
      ) : versions.length === 0 ? (
        <p className="text-meta">This setting has never been changed. It runs on its launch value: {setting.value} {setting.unit}.</p>
      ) : (
        <ol className="space-y-3">
          {versions.map((v) => (
            <li key={v.version} className="rounded-xl border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">Version {v.version}</span>
                {v.version === current ? <Badge tone="success">Current</Badge> : (
                  <Button size="sm" variant="outline" onClick={() => setTarget(v.version)}>Restore</Button>
                )}
              </div>
              <p className="mt-1 text-sm">{v.value} {setting.unit}</p>
              <p className="text-caption">{v.changedBy} · {formatDateTime(v.changedAt)}</p>
              {v.reason && <p className="text-caption">Reason: {v.reason}</p>}
            </li>
          ))}
        </ol>
      )}
      {chosen && (
        <ConfirmDialog
          open
          onClose={() => setTarget(null)}
          onConfirm={() => restore.mutate({ key: setting.key, version: chosen.version })}
          loading={restore.isPending}
          title={`Restore version ${chosen.version}?`}
          description={`This creates version ${current + 1} with the value “${chosen.value}”. Nothing in the history is removed.`}
          confirmLabel="Restore as new version"
        />
      )}
    </Drawer>
  );
}
