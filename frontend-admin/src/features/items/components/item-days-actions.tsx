"use client";

import { useState } from "react";
import { Button, Card, CardBody, CardHeader, Field, Input } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { useReasonLists } from "@/hooks/use-reason-lists";
import { useIsSuperAdmin } from "@/hooks/use-super-admin";
import type { ItemDetail } from "@/types/item";
import { useDaysAdjust } from "../hooks/use-items";

/** Super Admin only: add or remove paid days with a reason. The days can never go below the days already used. */
export function ItemDaysActions({ item }: { item: ItemDetail }) {
  const reasonsFor = useReasonLists();
  const isSuper = useIsSuperAdmin();
  const [direction, setDirection] = useState<"add" | "remove" | null>(null);
  const [qty, setQty] = useState("1");
  const adjust = useDaysAdjust(() => setDirection(null));
  const n = Number(qty);
  const valid = Number.isInteger(n) && n >= 1 && n <= 3650 && (direction !== "remove" || !item.daysBalance || n <= item.daysBalance.remaining);
  if (!isSuper || item.type === "review") return null;
  return (
    <Card>
      <CardHeader title="Paid days" description={item.daysBalance ? `${item.daysBalance.remaining} left (${item.daysBalance.bought} bought, ${item.daysBalance.used} used)` : undefined} />
      <CardBody className="flex flex-wrap gap-2">
        <Button variant="navy" size="sm" onClick={() => { setQty("1"); setDirection("add"); }}>Add days</Button>
        <Button variant="danger" size="sm" onClick={() => { setQty("1"); setDirection("remove"); }}>Remove days</Button>
      </CardBody>
      {direction && (
        <ReasonDialog
          open
          onClose={() => setDirection(null)}
          title={`${direction === "add" ? "Add" : "Remove"} days: ${item.title}`}
          description={direction === "add" ? "Adds paid days. The owner is notified." : "Removes paid days, never below the days already used. The owner is notified."}
          reasons={reasonsFor("days")}
          confirmLabel={direction === "add" ? "Add days" : "Remove days"}
          tone={direction === "remove" ? "danger" : "default"}
          pending={adjust.isPending}
          confirmDisabled={!valid}
          onConfirm={(v) => adjust.mutate({ itemId: item.id, direction, quantity: n, reason: v.reason, note: v.note || undefined })}
        >
          <Field label="Number of days" htmlFor="days-qty" required hint={direction === "remove" && item.daysBalance ? `Up to ${item.daysBalance.remaining}` : undefined}>
            <Input id="days-qty" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} />
          </Field>
        </ReasonDialog>
      )}
    </Card>
  );
}
