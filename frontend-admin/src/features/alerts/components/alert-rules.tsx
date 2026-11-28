"use client";

import { useState } from "react";
import { Badge, Button, Card, CardHeader, Field, Input } from "@/components/ui";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { usePermission } from "@/hooks/use-permission";
import { formatDateTime } from "@/lib/format";
import type { AlertRule } from "@/types/alert";
import { useAlertRules, useUpdateAlertRule } from "../hooks/use-alerts";

const TONE = { danger: "danger", warning: "warning", info: "info", success: "success" } as const;

function RuleRow({ rule, canEdit }: { rule: AlertRule; canEdit: boolean }) {
  const update = useUpdateAlertRule();
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(rule.threshold).map(([k, v]) => [k, String(v)])));
  const entries = Object.keys(rule.threshold);
  const parsed = Object.fromEntries(entries.map((k) => [k, Number(draft[k])]));
  const bad = (k: string) => draft[k] === "" || !Number.isFinite(parsed[k]) || parsed[k] < 0;
  const invalid = entries.some(bad);
  const changed = entries.some((k) => parsed[k] !== rule.threshold[k]);
  return (
    <li className="space-y-3 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            {rule.name}
            <Badge tone={TONE[rule.severity]}>{rule.severity}</Badge>
            {!rule.enabled && <Badge tone="neutral">Off</Badge>}
          </p>
          <p className="text-caption">Changed {formatDateTime(rule.updatedAt)}</p>
        </div>
        {canEdit && (
          <Button size="sm" variant="outline" loading={update.isPending && update.variables?.enabled !== undefined} onClick={() => update.mutate({ id: rule.id, enabled: !rule.enabled })}>
            {rule.enabled ? "Turn off" : "Turn on"}
          </Button>
        )}
      </div>
      {entries.length > 0 && (
        <div className="flex flex-wrap items-end gap-3">
          {entries.map((k) => (
            <Field key={k} label={k} htmlFor={`rule-${rule.id}-${k}`} error={bad(k) ? "Enter zero or more" : undefined}>
              <Input id={`rule-${rule.id}-${k}`} className="w-28" inputMode="numeric" disabled={!canEdit} value={draft[k] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))} />
            </Field>
          ))}
          {canEdit && (
            <Button size="sm" variant="navy" disabled={invalid || !changed} loading={update.isPending && update.variables?.threshold !== undefined} onClick={() => update.mutate({ id: rule.id, threshold: parsed })}>
              Save threshold
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

/** What raises an alert. Everyone with alerts.read sees the rules; changing one needs settings.manage. */
export function AlertRules() {
  const canEdit = usePermission("settings.manage");
  const query = useAlertRules(true);
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-section-title">Alert rules</h2>
      <QueryBoundary query={query} isEmpty={(d) => d.length === 0} empty={{ title: "No alert rules" }}>
        {(rules) => (
          <Card>
            <CardHeader title="Rules" description={canEdit ? "A change is logged in the audit log." : "Read-only. Changing a rule needs permission to manage settings."} />
            <ul className="divide-y divide-line">
              {rules.map((r) => (
                <RuleRow key={`${r.id}-${r.updatedAt}`} rule={r} canEdit={canEdit} />
              ))}
            </ul>
          </Card>
        )}
      </QueryBoundary>
    </section>
  );
}
