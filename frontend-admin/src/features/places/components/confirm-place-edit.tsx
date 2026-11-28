"use client";

import { ConfirmDialog, Skeleton } from "@/components/ui";
import { formatNumber } from "@/lib/format";
import type { PlaceEdit } from "@/types/place";
import { useApplyPlaceEdit, useImpact } from "../hooks/use-places";

/** Every place edit shows how many records it affects and asks to confirm (Rulebook 4.4.10.2). */
export function ConfirmPlaceEdit({ edit, summary, onClose, danger }: { edit: PlaceEdit | null; summary: string; onClose: () => void; danger?: boolean }) {
  const impact = useImpact(edit);
  const apply = useApplyPlaceEdit(onClose);
  return (
    <ConfirmDialog
      open={Boolean(edit)}
      onClose={onClose}
      onConfirm={() => edit && apply.mutate(edit)}
      loading={apply.isPending}
      confirmDisabled={impact.isPending}
      tone={danger ? "danger" : "default"}
      title="Confirm place change"
      confirmLabel="Apply change"
    >
      <p className="text-sm">{summary}</p>
      <p className="mt-3 rounded-xl bg-canvas px-4 py-3 text-sm">
        {impact.isPending ? (
          <Skeleton className="h-4 w-40" />
        ) : impact.data === null || impact.data === undefined ? (
          <>Every business location that uses this place is affected. The exact number is shown once the change is saved.</>
        ) : (
          <><strong className="tabular-nums">{formatNumber(impact.data)}</strong> records are affected.</>
        )}
      </p>
    </ConfirmDialog>
  );
}
