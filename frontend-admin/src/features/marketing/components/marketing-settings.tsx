"use client";

import { useState } from "react";
import { Badge, Button, Card, CardBody, CardHeader, Notice } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { EMERGENCY_REASONS, joinReason } from "@/constants/reasons";
import { KeyValues } from "@/components/admin/key-values";
import { formatDateTime } from "@/lib/format";
import type { MarketingStatus } from "@/types/marketing";
import { usePauseMarketing } from "../hooks/use-marketing";

/** AP 4.17 "Settings and state": On / Paused, the come-back template, and Pause / Restart (AP 11.4). */
export function MarketingSettings({ status }: { status: MarketingStatus }) {
  const [confirm, setConfirm] = useState(false);
  const toggle = usePauseMarketing(() => setConfirm(false));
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
      {/* NO BACKEND YET: the come-back email template is not in the API. */}
      <ReasonDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={(v) => toggle.mutate({ paused: !paused, reason: joinReason(v.reason, v.note) })}
        pending={toggle.isPending}
        reasons={paused ? EMERGENCY_REASONS.restart : EMERGENCY_REASONS.pause}
        tone={paused ? "default" : "danger"}
        title={paused ? "Restart marketing email?" : "Pause all marketing email?"}
        description={paused ? "The come-back email and news emails can go out again. Logged." : "The come-back email and any news email stop at once, including one mid-send. Logged."}
        confirmLabel={paused ? "Restart" : "Pause"}
      />
    </div>
  );
}
