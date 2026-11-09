"use client";

import { useState } from "react";
import { Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, Field, Notice, Textarea } from "@/components/ui";
import { KeyValues } from "@/components/admin/key-values";
import { formatDateTime } from "@/lib/format";
import { useSetEmergency } from "@/features/home/hooks/use-home";
import type { MarketingStatus } from "@/types/marketing";
import { useUpdateComeback } from "../hooks/use-marketing";

/** AP 4.17 "Settings and state": On / Paused, the come-back template, and Pause / Restart (AP 11.4). */
export function MarketingSettings({ status }: { status: MarketingStatus }) {
  const [confirm, setConfirm] = useState(false);
  const [template, setTemplate] = useState(status.comebackTemplate);
  const toggle = useSetEmergency(() => setConfirm(false));
  const save = useUpdateComeback();
  const paused = status.state === "Paused";
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader title="Marketing email state" action={paused ? <Badge tone="danger" dot>Paused</Badge> : <Badge tone="success" dot>On</Badge>} />
        <CardBody className="space-y-4">
          {status.pausedByBrake && <Notice tone="danger" title="Paused by spam complaints">The automatic brake stopped all marketing email. Only a Super Admin can restart it, by hand.</Notice>}
          <KeyValues rows={[{ label: "Paused by", value: status.pausedBy ?? (status.pausedByBrake ? "Automatic brake" : "—") }, { label: "Paused at", value: formatDateTime(status.pausedAt) }]} />
          <Button variant={paused ? "navy" : "danger"} onClick={() => setConfirm(true)}>{paused ? "Restart marketing email" : "Pause all marketing email"}</Button>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Come-back email template" description="Sent once to an account inactive for COMEBACK_DAYS (Rulebook 8.12.1)." />
        <CardBody className="space-y-3">
          <Field label="Template text" htmlFor="comeback">
            <Textarea id="comeback" rows={5} value={template} onChange={(e) => setTemplate(e.target.value)} maxLength={5000} />
          </Field>
          <Button size="sm" variant="navy" disabled={template === status.comebackTemplate || !template.trim()} loading={save.isPending} onClick={() => save.mutate(template)}>Save template</Button>
        </CardBody>
      </Card>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={() => toggle.mutate({ which: "marketing", on: !paused })}
        loading={toggle.isPending}
        tone={paused ? "default" : "danger"}
        title={paused ? "Restart marketing email?" : "Pause all marketing email?"}
        description={paused ? "The come-back email and news emails can go out again. Logged." : "The come-back email and any news email stop at once, including one mid-send. Logged."}
        confirmLabel={paused ? "Restart" : "Pause"}
      />
    </div>
  );
}
