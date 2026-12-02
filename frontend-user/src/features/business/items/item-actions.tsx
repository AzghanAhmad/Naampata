"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Copy, Eye, Gavel, MapPinned, MoreHorizontal, Pencil, RotateCcw, ShoppingBag, Square, Trash2, XCircle } from "lucide-react";
import { Button, ConfirmDialog, Dropdown, Field, Textarea, Tooltip, type DropdownItem } from "@/components/ui";
import { ITEM_LABELS, type ItemBase } from "@/types/item";
import { allowedActions, liveEditHint } from "./item-rules";
import { useItemFlow } from "./use-items";
import { itemEditHref, itemHref, itemListHref } from "./item-paths";

type Confirm = "cancel" | "end" | "delete" | "appeal" | null;

/** Every action the item's state allows, and only those (Rules 6.2.2, 6.5.1, 6.6.5; AU 3.2, 4.4). */
export function ItemActions({ item, compact, afterDelete, onBuyDays }: { item: ItemBase; compact?: boolean; afterDelete?: () => void; onBuyDays?: () => void }) {
  const router = useRouter();
  const flow = useItemFlow();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [appealText, setAppealText] = useState("");
  const can = allowedActions(item);
  const noun = ITEM_LABELS[item.kind].noun;
  const lost = item.daysLeft > 0 ? ` Its ${item.daysLeft} unused day${item.daysLeft === 1 ? " is" : "s are"} lost.` : "";
  const detail = itemHref(item.kind, item.id);
  const goEdit = (id: string, copy = false) => router.push(itemEditHref(item.kind, id, copy));
  const editHint = liveEditHint(item.kind);
  const buy = () => (onBuyDays ? onBuyDays() : router.push(`${detail}?buy=1`));

  const menu: DropdownItem[] = [
    ...(compact ? [{ label: "View", icon: <Eye className="h-4 w-4" />, onSelect: () => router.push(detail) }] : []),
    ...(can.edit ? [{ label: "Edit", icon: <Pencil className="h-4 w-4" />, onSelect: () => goEdit(item.id) }] : []),
    ...(can.buyDays ? [{ label: "Buy days", icon: <ShoppingBag className="h-4 w-4" />, onSelect: buy }] : []),
    ...(can.duplicate ? [{ label: "Duplicate", icon: <Copy className="h-4 w-4" />, onSelect: () => flow.duplicate.mutate(item.id, { onSuccess: (c) => goEdit(c.id) }) }] : []),
    ...(can.copyToPlace ? [{ label: "Copy to another place", icon: <MapPinned className="h-4 w-4" />, onSelect: () => flow.copyToPlace.mutate(item.id, { onSuccess: (c) => goEdit(c.id, true) }) }] : []),
    ...(can.fixAndRepublish ? [{ label: "Fix and republish", icon: <RotateCcw className="h-4 w-4" />, onSelect: () => flow.fixAndRepublish.mutate(item.id, { onSuccess: (c) => goEdit(c.id) }) }] : []),
    ...(can.appeal ? [{ label: "Appeal", icon: <Gavel className="h-4 w-4" />, onSelect: () => setConfirm("appeal") }] : []),
    ...(can.cancel ? [{ label: "Cancel", icon: <XCircle className="h-4 w-4" />, onSelect: () => setConfirm("cancel") }] : []),
    ...(can.end ? [{ label: "End now", icon: <Square className="h-4 w-4" />, onSelect: () => setConfirm("end") }] : []),
    ...(can.remove ? [{ label: "Delete", icon: <Trash2 className="h-4 w-4" />, danger: true, onSelect: () => setConfirm("delete") }] : []),
  ];

  return (
    <>
      {compact ? (
        <Dropdown label={`Actions for ${item.title}`} trigger={<MoreHorizontal className="h-4 w-4" />} items={menu} />
      ) : (
        <div className="flex flex-wrap gap-2">
          {can.edit && <Button size="sm" onClick={() => goEdit(item.id)}><Pencil className="h-4 w-4" />Edit</Button>}
          {can.editGreyed && (
            <Tooltip content={editHint}>
              <span tabIndex={0}><Button size="sm" variant="outline" disabled aria-disabled><Pencil className="h-4 w-4" />Edit</Button></span>
            </Tooltip>
          )}
          {can.buyDays && <Button size="sm" variant="navy" onClick={buy}><ShoppingBag className="h-4 w-4" />Buy days</Button>}
          {can.appeal && <Button size="sm" variant="outline" onClick={() => setConfirm("appeal")}><Gavel className="h-4 w-4" />Appeal</Button>}
          {can.fixAndRepublish && <Button size="sm" variant="outline" loading={flow.fixAndRepublish.isPending} onClick={() => flow.fixAndRepublish.mutate(item.id, { onSuccess: (c) => goEdit(c.id) })}><RotateCcw className="h-4 w-4" />Fix and republish</Button>}
          {can.duplicate && <Button size="sm" variant="outline" loading={flow.duplicate.isPending} onClick={() => flow.duplicate.mutate(item.id, { onSuccess: (c) => goEdit(c.id) })}><Copy className="h-4 w-4" />Duplicate</Button>}
          {can.copyToPlace && <Button size="sm" variant="outline" loading={flow.copyToPlace.isPending} onClick={() => flow.copyToPlace.mutate(item.id, { onSuccess: (c) => goEdit(c.id, true) })}><MapPinned className="h-4 w-4" />Copy to another place</Button>}
          {can.cancel && <Button size="sm" variant="outline" onClick={() => setConfirm("cancel")}><XCircle className="h-4 w-4" />Cancel</Button>}
          {can.end && <Button size="sm" variant="outline" onClick={() => setConfirm("end")}><Ban className="h-4 w-4" />End now</Button>}
          {can.remove && <Button size="sm" variant="ghost" className="text-danger" onClick={() => setConfirm("delete")}><Trash2 className="h-4 w-4" />Delete</Button>}
        </div>
      )}
      {can.locked && !compact && <p className="mt-2 text-caption">End, Cancel, Delete and Duplicate are locked while this is being reviewed.</p>}

      <ConfirmDialog
        open={confirm === "cancel"}
        onClose={() => setConfirm(null)}
        title={`Cancel this ${noun}?`}
        description={`It leaves every public screen at once and people who saved it are told. Its page will say it was cancelled.${lost} Days are not returned.`}
        confirmLabel={`Cancel ${noun}`}
        tone="danger"
        loading={flow.cancel.isPending}
        onConfirm={() => flow.cancel.mutate(item.id, { onSuccess: () => setConfirm(null) })}
      />
      <ConfirmDialog
        open={confirm === "end"}
        onClose={() => setConfirm(null)}
        title={`End this ${noun} now?`}
        description={`It leaves every public screen at once and can't be restarted.${lost} Days are not returned.`}
        confirmLabel="End now"
        tone="danger"
        loading={flow.end.isPending}
        onConfirm={() => flow.end.mutate(item.id, { onSuccess: () => setConfirm(null) })}
      />
      <ConfirmDialog
        open={confirm === "delete"}
        onClose={() => setConfirm(null)}
        title={`Delete this ${noun}?`}
        description={`It is removed for good and can't be undone. Anyone who saved it will see "No longer available".${lost}`}
        confirmLabel="Delete"
        tone="danger"
        loading={flow.remove.isPending}
        onConfirm={() => flow.remove.mutate(item.id, { onSuccess: () => { setConfirm(null); afterDelete?.(); } })}
      />
      <ConfirmDialog
        open={confirm === "appeal"}
        onClose={() => setConfirm(null)}
        title="Appeal this decision"
        description="A different person from the one who decided looks at your appeal. You'll be told the result."
        confirmLabel="Send appeal"
        loading={flow.appeal.isPending}
        onConfirm={() => flow.appeal.mutate({ id: item.id, message: appealText.trim() }, { onSuccess: () => { setConfirm(null); setAppealText(""); } })}
      >
        {/* TODO(spec): Rule 3.10 owns the appeal form; no field limit is given here, so the report-detail limit is reused. */}
        <Field label="What should we know? (optional)" htmlFor="appeal-text" count={{ value: appealText.length, max: 500 }}>
          <Textarea id="appeal-text" rows={4} maxLength={500} value={appealText} onChange={(e) => setAppealText(e.target.value)} />
        </Field>
      </ConfirmDialog>
    </>
  );
}
