"use client";

import { Notice } from "@/components/ui";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { noticeChannels, type AffiliateNotice } from "@/constants/affiliates";
import type { ReasonForm } from "@/schemas/reason.schema";

/**
 * Every affiliate action: a reason from the list, a typed reason (AF 11.1), a confirmation step, and a line saying
 * what the affiliate will be told (AF 10). Nothing here is bulk; one dialog changes one record.
 */
export function AffiliateActionDialog({
  title,
  effect,
  notice,
  reasons,
  confirmLabel,
  tone,
  pending,
  onClose,
  onConfirm,
  confirmDisabled,
  children,
}: {
  title: string;
  effect: string;
  notice?: AffiliateNotice;
  reasons: readonly string[];
  confirmLabel: string;
  tone?: "danger" | "default";
  pending?: boolean;
  onClose: () => void;
  onConfirm: (v: ReasonForm) => void;
  confirmDisabled?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <ReasonDialog
      open
      onClose={onClose}
      title={title}
      description={effect}
      reasons={reasons}
      confirmLabel={confirmLabel}
      tone={tone}
      pending={pending}
      noteRequired
      noteLabel="Typed reason"
      confirmDisabled={confirmDisabled}
      onConfirm={onConfirm}
    >
      {notice && (
        <Notice tone="info">
          The affiliate is told ({noticeChannels(notice)}): {notice.summary}
        </Notice>
      )}
      {children}
    </ReasonDialog>
  );
}
