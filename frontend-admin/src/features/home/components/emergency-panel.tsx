"use client";

import { useState } from "react";
import { MailX, MessageSquareOff, UserX } from "lucide-react";
import { Badge, Button, Card, CardHeader } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { EMERGENCY_REASONS, joinReason } from "@/constants/reasons";
import { usePermissions } from "@/hooks/use-permission";
import { formatDateTime } from "@/lib/format";
import type { EmergencyState, EmergencySwitch } from "@/types/setting";
import type { PermissionKey } from "@/types/permission";
import { useSetEmergency } from "../hooks/use-home";

const SWITCHES: { id: EmergencySwitch; label: string; effect: string; key: PermissionKey; icon: React.ReactNode; field: keyof EmergencyState }[] = [
  { id: "chat", label: "Pause all chat sending", effect: "No one can send chat messages until restarted (CH 11.6).", key: "PAUSE_CHAT", icon: <MessageSquareOff className="h-4 w-4" />, field: "chatPaused" },
  { id: "admin_logins", label: "Pause new admin logins", effect: "Everyone but Super Admins is kept out of new sign-ins.", key: "PAUSE_ADMIN_LOGINS", icon: <UserX className="h-4 w-4" />, field: "adminLoginsPaused" },
  { id: "marketing", label: "Pause all marketing email", effect: "The come-back email and any news email stop at once, including one mid-send.", key: "MANAGE_MARKETING_EMAIL", icon: <MailX className="h-4 w-4" />, field: "marketingPaused" },
];

/** AP 11.4: three Super Admin switches, each with confirmation, each logged. None touches public content. */
export function EmergencyPanel({ state }: { state: EmergencyState }) {
  const held = usePermissions();
  const [pending, setPending] = useState<{ id: EmergencySwitch; on: boolean } | null>(null);
  const mutation = useSetEmergency(() => setPending(null));
  // AP 11.4: Super Admin only. The API checks the role on every call; the panel shows only for the admin-management permission.
  const visible = held.includes("admin.manage") ? SWITCHES : [];
  if (visible.length === 0) return null;
  const current = SWITCHES.find((s) => s.id === pending?.id);

  return (
    <Card>
      <CardHeader title="Emergency switches" description={state.changedAt ? `Last changed by ${state.changedBy} at ${formatDateTime(state.changedAt)}` : "All switches off"} />
      <ul className="divide-y divide-line">
        {visible.map((s) => {
          const on = Boolean(state[s.field]);
          return (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
              <div className="flex min-w-0 items-start gap-3">
                <span className="mt-0.5 rounded-lg bg-navy-50 p-1.5 text-navy-700">{s.icon}</span>
                <div>
                  <p className="text-sm font-medium">{s.label}</p>
                  <p className="text-caption">{s.effect}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                {on ? <Badge tone="danger" dot>On</Badge> : <Badge>Off</Badge>}
                <Button size="sm" variant={on ? "outline" : "danger"} onClick={() => setPending({ id: s.id, on: !on })}>
                  {on ? "Restart" : "Turn on"}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {current && pending && (
        <ReasonDialog
          open
          onClose={() => setPending(null)}
          onConfirm={(v) => mutation.mutate({ which: pending.id, on: pending.on, reason: joinReason(v.reason, v.note) })}
          pending={mutation.isPending}
          reasons={pending.on ? EMERGENCY_REASONS.pause : EMERGENCY_REASONS.restart}
          tone={pending.on ? "danger" : "default"}
          title={pending.on ? `${current.label}?` : `Restart: ${current.label.replace("Pause ", "")}?`}
          description={pending.on ? current.effect : "Normal operation resumes. This is logged."}
          confirmLabel={pending.on ? "Turn on switch" : "Restart"}
        />
      )}
    </Card>
  );
}
