"use client";

import { useState } from "react";
import { Button, Card, CardBody, CardHeader, Field, Input, Select } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { useReasonLists } from "@/hooks/use-reason-lists";
import { BUSINESS_CATEGORIES } from "@/constants/geo";
import { usePermissions } from "@/hooks/use-permission";
import type { ListingActionKind, ListingDetail } from "@/types/listing";
import type { PermissionKey } from "@/types/permission";
import { useListingAction } from "../hooks/use-listings";

const ACTIONS: { kind: ListingActionKind; label: string; key: PermissionKey; effect: string }[] = [
  { kind: "suspend", label: "Suspend listing", key: "SUSPEND_LISTING", effect: "Hides the listing, with a reason (Rulebook 6.3)." },
  { kind: "restore", label: "Restore listing", key: "SUSPEND_LISTING", effect: "Lifts the suspension." },
  { kind: "suspend_duplicate", label: "Suspend as duplicate", key: "SUSPEND_DUPLICATE_LISTING", effect: "Suspends this one of two listings for the same shop. Its reviews stay with it (BL 11.3A.3)." },
  { kind: "move_pin", label: "Move map pin", key: "MOVE_PIN", effect: "Moves the listing's pin. The owner is notified (ML 10.4)." },
  { kind: "correct_category", label: "Correct category", key: "CORRECT_CATEGORY", effect: "Fixes a wrongly set category. The owner is notified (BL 11.6)." },
];

/** AP 4.7 actions. There is no edit-listing action: admins never edit live words or images. */
export function ListingActions({ listing }: { listing: ListingDetail }) {
  const held = usePermissions();
  const reasonsFor = useReasonLists();
  const [active, setActive] = useState<ListingActionKind | null>(null);
  const [pin, setPin] = useState({ lat: String(listing.pin.lat.toFixed(5)), lng: String(listing.pin.lng.toFixed(5)) });
  const [category, setCategory] = useState(listing.category);
  const action = useListingAction(() => setActive(null));

  const valid = ACTIONS.filter((a) => {
    if (a.kind === "restore") return listing.state === "Suspended";
    if (a.kind === "suspend" || a.kind === "suspend_duplicate") return listing.state !== "Suspended";
    return true;
  }).filter((a) => held.includes(a.key));
  const spec = ACTIONS.find((a) => a.kind === active);
  const pinValid = !Number.isNaN(Number(pin.lat)) && !Number.isNaN(Number(pin.lng)) && Math.abs(Number(pin.lat)) <= 90 && Math.abs(Number(pin.lng)) <= 180;

  return (
    <Card>
      <CardHeader title="Actions" description="Each needs a reason and is logged." />
      <CardBody className="flex flex-wrap gap-2">
        {valid.length === 0 && <p className="text-meta">Your roles hold no listing actions.</p>}
        {valid.map((a) => (
          <Button key={a.kind} variant={a.kind.startsWith("suspend") ? "danger" : "outline"} onClick={() => setActive(a.kind)}>
            {a.label}
          </Button>
        ))}
      </CardBody>
      {spec && active && (
        <ReasonDialog
          open
          onClose={() => setActive(null)}
          title={`${spec.label}: ${listing.name}`}
          description={spec.effect}
          reasons={reasonsFor(`listing:${active}`)}
          confirmLabel={spec.label}
          tone={active.startsWith("suspend") ? "danger" : "default"}
          pending={action.isPending}
          confirmDisabled={active === "move_pin" ? !pinValid : active === "correct_category" ? category === listing.category : false}
          onConfirm={(v) =>
            action.mutate({
              listingId: listing.id,
              kind: active,
              reason: v.reason,
              note: v.note || undefined,
              pin: active === "move_pin" ? { lat: Number(pin.lat), lng: Number(pin.lng) } : undefined,
              category: active === "correct_category" ? category : undefined,
            })
          }
        >
          {active === "move_pin" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Latitude" htmlFor="pin-lat" error={pinValid ? undefined : "Enter a valid point"}>
                <Input id="pin-lat" inputMode="decimal" value={pin.lat} onChange={(e) => setPin({ ...pin, lat: e.target.value })} />
              </Field>
              <Field label="Longitude" htmlFor="pin-lng">
                <Input id="pin-lng" inputMode="decimal" value={pin.lng} onChange={(e) => setPin({ ...pin, lng: e.target.value })} />
              </Field>
            </div>
          )}
          {active === "correct_category" && (
            <Field label="Correct category" htmlFor="cat" hint={`Currently: ${listing.category}`}>
              <Select id="cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                {BUSINESS_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </Select>
            </Field>
          )}
        </ReasonDialog>
      )}
    </Card>
  );
}
