"use client";

import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button, Card, CardBody, CardHeader, Field, Input, Select } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { LISTING_ACTION_REASONS } from "@/constants/reasons";
import { useIsSuperAdmin } from "@/hooks/use-super-admin";
import type { ListingDetail } from "@/types/listing";
import { useCategoryTree, useListingAction } from "../hooks/use-listings";

const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps?q=${lat},${lng}`;

/** Super Admin only (AP 4.7, BL 11.3, BL 11.6): move the map pin, correct a wrongly set category. The owner is told the old and the new value. */
export function ListingCorrections({ listing }: { listing: ListingDetail }) {
  const isSuper = useIsSuperAdmin();
  const [active, setActive] = useState<"pin" | "category" | null>(null);
  const [lat, setLat] = useState(listing.pin ? String(listing.pin.lat) : "");
  const [lng, setLng] = useState(listing.pin ? String(listing.pin.lng) : "");
  const [category, setCategory] = useState("");
  const tree = useCategoryTree(active === "category");
  const action = useListingAction(() => setActive(null));

  const nLat = Number(lat);
  const nLng = Number(lng);
  const pinValid = lat.trim() !== "" && lng.trim() !== "" && Number.isFinite(nLat) && Number.isFinite(nLng) && Math.abs(nLat) <= 90 && Math.abs(nLng) <= 180;
  const groups = useMemo(() => tree.data ?? [], [tree.data]);

  if (!isSuper) return null;
  return (
    <Card>
      <CardHeader title="Corrections" description="Super Admin only. Each needs a reason, is logged, and the owner is told the old and the new value." />
      <CardBody className="flex flex-wrap gap-2">
        <Button variant="navy" onClick={() => setActive("pin")}>Move map pin</Button>
        <Button variant="navy" onClick={() => setActive("category")}>Correct category</Button>
      </CardBody>
      {active === "pin" && (
        <ReasonDialog
          open
          onClose={() => setActive(null)}
          title={`Move map pin: ${listing.name}`}
          description={`Now: ${listing.pin ? `${listing.pin.lat.toFixed(5)}, ${listing.pin.lng.toFixed(5)}` : "not set"}. The admin panel has no map: type the new coordinates and check them with the link.`}
          reasons={LISTING_ACTION_REASONS.move_pin}
          confirmLabel="Move pin"
          pending={action.isPending}
          confirmDisabled={!pinValid}
          onConfirm={(v) => action.mutate({ listingId: listing.id, kind: "move_pin", reason: v.reason, note: v.note || undefined, pin: { lat: nLat, lng: nLng } })}
        >
          <div className="grid grid-cols-2 gap-3">
            <Field label="Latitude" htmlFor="pin-lat" required hint="-90 to 90">
              <Input id="pin-lat" inputMode="decimal" value={lat} onChange={(e) => setLat(e.target.value)} />
            </Field>
            <Field label="Longitude" htmlFor="pin-lng" required hint="-180 to 180">
              <Input id="pin-lng" inputMode="decimal" value={lng} onChange={(e) => setLng(e.target.value)} />
            </Field>
          </div>
          {pinValid ? (
            <a href={mapsLink(nLat, nLng)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-navy-700 hover:text-brand-700">
              Open in Google Maps <ExternalLink className="h-3.5 w-3.5" aria-hidden />
            </a>
          ) : (
            <p className="text-caption">Enter valid coordinates to get a preview link.</p>
          )}
        </ReasonDialog>
      )}
      {active === "category" && (
        <ReasonDialog
          open
          onClose={() => setActive(null)}
          title={`Correct category: ${listing.name}`}
          description={`Now: ${listing.category}.`}
          reasons={LISTING_ACTION_REASONS.correct_category}
          confirmLabel="Correct category"
          pending={action.isPending}
          confirmDisabled={!category}
          onConfirm={(v) => action.mutate({ listingId: listing.id, kind: "correct_category", reason: v.reason, note: v.note || undefined, category })}
        >
          <Field label="Correct category" htmlFor="cat-pick" required>
            <Select id="cat-pick" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">{tree.isLoading ? "Loading…" : "Choose a category…"}</option>
              {groups.map((g) =>
                g.children.length ? (
                  <optgroup key={g.id} label={g.name}>
                    {g.children.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </optgroup>
                ) : (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ),
              )}
            </Select>
          </Field>
        </ReasonDialog>
      )}
    </Card>
  );
}
