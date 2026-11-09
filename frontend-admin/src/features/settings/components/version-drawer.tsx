"use client";

import { useState } from "react";
import { Badge, Button, ConfirmDialog, Drawer } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import type { PlatformSetting } from "@/types/setting";
import { useRestoreSetting } from "../hooks/use-settings";

/** AP 5.5: restoring creates a NEW version with the old value; history is never rewound. */
export function VersionDrawer({ setting, onClose }: { setting: PlatformSetting; onClose: () => void }) {
  const [target, setTarget] = useState<number | null>(null);
  const restore = useRestoreSetting(() => setTarget(null));
  const chosen = setting.versions.find((v) => v.version === target);
  return (
    <Drawer open onClose={onClose} title={setting.key} description="Version history">
      <ol className="space-y-3">
        {[...setting.versions].reverse().map((v) => (
          <li key={v.version} className="rounded-xl border border-line p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Version {v.version}</span>
              {v.version === setting.version ? <Badge tone="success">Current</Badge> : (
                <Button size="sm" variant="outline" onClick={() => setTarget(v.version)}>Restore</Button>
              )}
            </div>
            <p className="mt-1 text-sm">{v.value} {setting.unit}</p>
            <p className="text-caption">{v.changedBy} · {formatDateTime(v.changedAt)}</p>
          </li>
        ))}
      </ol>
      {chosen && (
        <ConfirmDialog
          open
          onClose={() => setTarget(null)}
          onConfirm={() => restore.mutate({ key: setting.key, version: chosen.version })}
          loading={restore.isPending}
          title={`Restore version ${chosen.version}?`}
          description={`This creates version ${setting.version + 1} with the value “${chosen.value}”. Nothing in the history is removed.`}
          confirmLabel="Restore as new version"
        />
      )}
    </Drawer>
  );
}
