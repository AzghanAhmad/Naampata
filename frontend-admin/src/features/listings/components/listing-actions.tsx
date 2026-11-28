"use client";

import { useState } from "react";
import { Button, Card, CardBody, CardHeader } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { LISTING_ACTION_LABELS } from "@/constants/reasons";
import { useReasonLists } from "@/hooks/use-reason-lists";
import { usePermissions } from "@/hooks/use-permission";
import type { ListingActionKind, ListingDetail, ListingState } from "@/types/listing";
import type { PermissionKey } from "@/types/permission";
import { useListingAction } from "../hooks/use-listings";

interface ActionSpec {
  kind: Extract<ListingActionKind, "approve" | "reject" | "suspend" | "restore">;
  key: PermissionKey;
  /** The business states the API allows this move from (BL 11). */
  from: ListingState;
  effect: string;
  danger?: boolean;
}

/** Pending to Live or Rejected, Live to Suspended, Suspended to Live. The API refuses every other move. */
const ACTIONS: ActionSpec[] = [
  { kind: "approve", key: "business.approve", from: "Pending", effect: "Makes the business live. The owner is notified." },
  { kind: "reject", key: "business.reject", from: "Pending", effect: "Rejects the business with a reason the owner can read. The owner is notified.", danger: true },
  { kind: "suspend", key: "business.suspend", from: "Live", effect: "Hides the business with a reason the owner can read (Rulebook 6.3). The owner is notified.", danger: true },
  { kind: "restore", key: "business.restore", from: "Suspended", effect: "Lifts the suspension. The business is live again." },
];

/** AP 4.7 actions. There is no edit action: admins never edit a business's live words or images. */
export function ListingActions({ listing }: { listing: ListingDetail }) {
  const held = usePermissions();
  const reasonsFor = useReasonLists();
  const [active, setActive] = useState<ActionSpec["kind"] | null>(null);
  const action = useListingAction(() => setActive(null));

  const valid = ACTIONS.filter((a) => a.from === listing.state && held.includes(a.key));
  const spec = ACTIONS.find((a) => a.kind === active);
  const anyForState = ACTIONS.some((a) => a.from === listing.state);

  return (
    <Card>
      <CardHeader title="Actions" description="Each needs a reason and is logged." />
      <CardBody className="flex flex-wrap gap-2">
        {valid.length === 0 && (
          <p className="text-meta">{anyForState ? "Your roles hold no actions for this status." : `A ${listing.state.toLowerCase()} business has no admin actions.`}</p>
        )}
        {valid.map((a) => (
          <Button key={a.kind} variant={a.danger ? "danger" : "navy"} onClick={() => setActive(a.kind)}>
            {LISTING_ACTION_LABELS[a.kind]}
          </Button>
        ))}
      </CardBody>
      {spec && active && (
        <ReasonDialog
          open
          onClose={() => setActive(null)}
          title={`${LISTING_ACTION_LABELS[active]}: ${listing.name}`}
          description={spec.effect}
          reasons={reasonsFor(`listing:${active}`)}
          confirmLabel={LISTING_ACTION_LABELS[active]}
          tone={spec.danger ? "danger" : "default"}
          pending={action.isPending}
          onConfirm={(v) => action.mutate({ listingId: listing.id, kind: active, reason: v.reason, note: v.note || undefined })}
        />
      )}
    </Card>
  );
}
