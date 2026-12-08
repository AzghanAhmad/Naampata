"use client";

import { useState } from "react";
import { Badge, Button, Card, Radio, Textarea } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { joinReason, LEGAL_PUBLISH_REASONS } from "@/constants/reasons";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { formatDate } from "@/lib/format";
import type { LegalPage } from "@/types/setting";
import { usePermission } from "@/hooks/use-permission";
import { useLegalPages, usePublishLegal } from "../hooks/use-settings";

/** PRD-02 5.5: publish a new legal page version, marked "material" or "small" in one action. */
export function LegalPanel() {
  const query = useLegalPages();
  const canPublish = usePermission("settings.manage");
  const [target, setTarget] = useState<LegalPage | null>(null);
  const [body, setBody] = useState("");
  const [history, setHistory] = useState<string | null>(null);
  const [change, setChange] = useState<"material" | "small">("small");
  const publish = usePublishLegal(() => setTarget(null));
  return (
    <QueryBoundary query={query}>
      {(pages) => (
        <Card>
          <ul className="divide-y divide-line">
            {pages.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                <div>
                  <p className="text-sm font-medium">{p.title} <span className="font-mono text-xs text-muted">{p.path}</span></p>
                  <p className="text-caption">{p.version === 0 ? "Not published yet" : <>Version {p.version} · published {formatDate(p.publishedAt)} · <Badge tone={p.lastChange === "material" ? "warning" : "neutral"}>{p.lastChange}</Badge></>}</p>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" variant="ghost" onClick={() => setHistory(history === p.id ? null : p.id)}>Version history</Button>
                  {p.reserved ? <Badge>Reserved, unpublished</Badge> : (
                    <Button disabled={!canPublish} size="sm" variant="outline" onClick={() => { setChange("small"); setBody(p.body); setTarget(p); }}>Edit and publish</Button>
                  )}
                </div>
                {history === p.id && (
                  <ul className="w-full space-y-1 text-caption">
                    {p.history.length === 0 && <li>No versions published yet.</li>}
                    {p.history.map((h) => <li key={h.version}>Version {h.version} · {formatDate(h.publishedAt)} · {h.change} · {h.by}</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          {target && (
            <ReasonDialog
              open
              onClose={() => setTarget(null)}
              onConfirm={(v) => publish.mutate({ id: target.id, change, body, reason: joinReason(v.reason, v.note) })}
              pending={publish.isPending}
              reasons={LEGAL_PUBLISH_REASONS}
              title={`Publish ${target.title} version ${target.version + 1}?`}
              confirmLabel="Publish"
            >
              <Textarea rows={8} value={body} onChange={(e) => setBody(e.target.value)} aria-label="Page text" className="mb-3" />
              <fieldset className="space-y-2">
                <legend className="mb-2 text-label">Kind of change</legend>
                <Radio name="legal-change" label="Small change" checked={change === "small"} onChange={() => setChange("small")} />
                <Radio name="legal-change" label="Material change" checked={change === "material"} onChange={() => setChange("material")} />
              </fieldset>
              <p className="mt-3 text-caption">
                {change === "material"
                  ? "Material change: every user must accept the new version before they continue. Super Admins are alerted and emailed, and the change is logged."
                  : "Small change: users are not asked to accept again. Super Admins are alerted and emailed, and the change is logged."}
              </p>
            </ReasonDialog>
          )}
        </Card>
      )}
    </QueryBoundary>
  );
}
