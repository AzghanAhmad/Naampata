"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Dropdown } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { usePermissions } from "@/hooks/use-permission";
import type { OfferActionKind, OfferRow, OfferStatus } from "@/types/offer";
import { useOfferAction } from "../hooks/use-offers";

const LABEL: Record<OfferActionKind, string> = { approve: "Approve", decline: "Decline", suspend: "Suspend", restore: "Restore" };
const REASONS: Record<OfferActionKind, readonly string[]> = {
  approve: ["Passed the check"],
  decline: ["Misleading or unclear offer", "Photo or wording not allowed", "Wrong place or scope", "Missing information", "Other"],
  suspend: ["Fake or misleading", "Spam", "Scam", "Inappropriate", "Banned or regulated goods", "Other"],
  restore: ["Removed by mistake", "Reviewed again and fine"],
};

interface Spec { kind: OfferActionKind; from: OfferStatus[]; effect: string; danger?: boolean }
const ACTIONS: Spec[] = [
  { kind: "approve", from: ["PENDING"], effect: "Approves the offer. It becomes public once it also has paid days. The owner is notified." },
  { kind: "decline", from: ["PENDING"], effect: "Sends the offer back to the owner as a draft with your reason. The owner is notified.", danger: true },
  { kind: "suspend", from: ["PENDING", "SCHEDULED", "LIVE"], effect: "Hides the offer from the public with a reason the owner can read. The owner is notified.", danger: true },
  { kind: "restore", from: ["REMOVED"], effect: "Brings a suspended offer back." },
];

/** Per-row actions, same style as the Listings table: needs listing.moderate, every move asks for a reason and is logged. */
export function OfferRowActions({ offer }: { offer: OfferRow }) {
  const held = usePermissions();
  const [active, setActive] = useState<OfferActionKind | null>(null);
  const action = useOfferAction(() => setActive(null));
  const valid = held.includes("listing.moderate") ? ACTIONS.filter((a) => a.from.includes(offer.status)) : [];
  const spec = ACTIONS.find((a) => a.kind === active);
  if (valid.length === 0) return <span className="text-meta">—</span>;
  return (
    <div onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      <Dropdown
        label={`Actions for ${offer.title}`}
        trigger={<span className="inline-flex items-center gap-1 text-meta font-medium">Actions <ChevronDown className="h-4 w-4" aria-hidden /></span>}
        items={valid.map((a) => ({ label: LABEL[a.kind], danger: a.danger, onSelect: () => setActive(a.kind) }))}
      />
      {spec && active && (
        <ReasonDialog
          open
          onClose={() => setActive(null)}
          title={`${LABEL[active]}: ${offer.title}`}
          description={spec.effect}
          reasons={REASONS[active]}
          confirmLabel={LABEL[active]}
          tone={spec.danger ? "danger" : "default"}
          pending={action.isPending}
          onConfirm={(v) => action.mutate({ offerId: offer.id, kind: active, reason: v.reason, note: v.note || undefined })}
        />
      )}
    </div>
  );
}
