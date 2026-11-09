"use client";

import Link from "next/link";
import { AlertOctagon, AlertTriangle, CheckCircle2, Info, Mail } from "lucide-react";
import { Badge, Button } from "@/components/ui";
import { DigestPanel } from "./digest-panel";
import { formatDateTime, timeAgo } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { AdminAlert, AlertSeverity } from "@/types/alert";

const ICON: Record<AlertSeverity, React.ReactNode> = {
  danger: <AlertOctagon className="h-5 w-5 text-danger" aria-label="Urgent" />,
  warning: <AlertTriangle className="h-5 w-5 text-warning" aria-label="Warning" />,
  info: <Info className="h-5 w-5 text-info" aria-label="Information" />,
  success: <CheckCircle2 className="h-5 w-5 text-success" aria-label="Done" />,
};

export function AlertRow({ alert, onAcknowledge, pending, compact }: { alert: AdminAlert; onAcknowledge?: () => void; pending?: boolean; compact?: boolean }) {
  const acked = Boolean(alert.acknowledgedAt);
  return (
    <li className={cn("flex gap-3 px-5 py-4", acked && "opacity-70")}>
      <span className="mt-0.5 shrink-0">{ICON[alert.severity]}</span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <Link href={alert.href} className="text-sm font-semibold text-ink hover:text-brand-700">
            {alert.title}
          </Link>
          <time dateTime={alert.createdAt} className="text-caption" title={formatDateTime(alert.createdAt)}>
            {timeAgo(alert.createdAt)}
          </time>
        </div>
        {!compact && <p className="mt-0.5 text-sm text-muted">{alert.description}</p>}
        {!compact && alert.digest && <DigestPanel alertId={alert.id} digest={alert.digest} />}
        {!compact && (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            {alert.emailed && (
              <Badge tone="neutral">
                <Mail className="h-3 w-3" aria-hidden /> Also emailed
              </Badge>
            )}
            {acked ? (
              <span className="text-caption">
                Acknowledged by {alert.acknowledgedBy} · {formatDateTime(alert.acknowledgedAt)}
              </span>
            ) : (
              onAcknowledge && (
                <Button size="sm" variant="outline" onClick={onAcknowledge} loading={pending}>
                  Acknowledge
                </Button>
              )
            )}
          </div>
        )}
      </div>
    </li>
  );
}
