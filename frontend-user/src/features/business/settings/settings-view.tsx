"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { History } from "lucide-react";
import { Button, ButtonLink, Card, CardBody, CardHeader, ConfirmDialog, Field, Input, Notice } from "@/components/ui";
import { PageHeader } from "@/components/layout/page-header";
import type { OwnerListing } from "@/services/business.service";
import { useItems, useListingLifecycle, useMyListing } from "../hooks/use-business";
import { QueryBoundary } from "../components/primitives";
import { TeamCard } from "./team-card";

function DeleteListing({ l }: { l: OwnerListing }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const { remove } = useListingLifecycle();
  const items = useItems();
  const days = (items.data ?? []).reduce((n, i) => n + i.daysLeft, 0);
  const suspended = l.state === "SUSPENDED";
  return (
    <Card className="border-red-200">
      <CardHeader title="Delete listing" description="Deleting can't be undone." />
      <CardBody className="space-y-3">
        {suspended && <Notice tone="danger">A suspended listing can&apos;t be deleted until its case closes.</Notice>}
        <Button variant="danger" disabled={suspended} onClick={() => setOpen(true)}>Delete listing</Button>
      </CardBody>
      <ConfirmDialog
        open={open}
        onClose={() => { setOpen(false); setTyped(""); }}
        tone="danger"
        title="Delete your listing?"
        confirmLabel="Delete for ever"
        loading={remove.isPending}
        confirmDisabled={typed !== l.name}
        onConfirm={() => remove.mutate(typed, { onSuccess: () => router.push("/account") })}
        description={
          <>
            Your profile, reviews and followers are removed, and every offer, event, auction and business opportunity is hidden at once.{" "}
            <strong className="text-ink">{days} unused paid day{days === 1 ? "" : "s"}</strong> will be lost at once. This can&apos;t be undone.
          </>
        }
      >
        <Field label={`Type ${l.name} to confirm`} htmlFor="confirm-name">
          <Input id="confirm-name" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </Field>
      </ConfirmDialog>
    </Card>
  );
}

/** BL 5.5: switching off hides the listing everywhere public (search, browse, detail, map, requests, chat); it is reversible and never asks why. */
function Activation({ l }: { l: OwnerListing }) {
  const { setActive } = useListingLifecycle();
  const [confirm, setConfirm] = useState(false);
  const live = l.state === "LIVE";
  if (!live && l.state !== "DEACTIVATED") return null;
  return (
    <Card>
      <CardHeader
        title={live ? "Switch off listing" : "Switch back on"}
        description={live ? "Hide your listing from customers. Switch it back on at any time." : "Your listing is hidden. Switch it back on to be found again."}
        action={<Button variant={live ? "outline" : "navy"} size="sm" loading={setActive.isPending} onClick={() => (live ? setConfirm(true) : setActive.mutate(true))}>{live ? "Switch off" : "Switch back on"}</Button>}
      />
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Switch off your listing?"
        description="Customers will no longer find it in search or browse, and it will not open for them. Your reviews, messages and plan stay as they are. You can switch it back on at any time."
        confirmLabel="Switch off"
        loading={setActive.isPending}
        onConfirm={() => setActive.mutate(false, { onSuccess: () => setConfirm(false) })}
      />
    </Card>
  );
}

export function SettingsView() {
  const q = useMyListing();
  return (
    <>
      <PageHeader title="Listing settings" actions={<ButtonLink href="/account/business/history" variant="outline"><History className="h-4 w-4" />History</ButtonLink>} />
      <QueryBoundary query={q}>
        {(l) => (
          <div className="space-y-5">
            <Card><CardHeader title="Edit your listing" description="Change any of the 20 steps." action={l.state === "SUSPENDED" ? undefined : <ButtonLink href="/account/business/listing/edit" size="sm">Edit</ButtonLink>} /></Card>
            <Card><CardHeader title="Plan" description={l.plan === "PAID" ? "Paid plan" : "Free plan"} action={<ButtonLink href="/account/business/plan" size="sm" variant="outline">Plans</ButtonLink>} /></Card>
            <TeamCard l={l} />
            <Activation l={l} />
            <DeleteListing l={l} />
          </div>
        )}
      </QueryBoundary>
    </>
  );
}
