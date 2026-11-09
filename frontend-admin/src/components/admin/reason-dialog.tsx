"use client";

import { useEffect, useId } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Field, Modal, Select, Textarea } from "@/components/ui";
import { NOTE_MAX } from "@/constants/reasons";
import { reasonSchema, type ReasonForm } from "@/schemas/reason.schema";

interface ReasonDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  reasons: readonly string[];
  confirmLabel: string;
  tone?: "danger" | "default";
  pending?: boolean;
  /** Rulebook 3.10.3 solo case needs a one-line written reason. */
  noteRequired?: boolean;
  noteLabel?: string;
  onConfirm: (values: ReasonForm) => void;
  children?: React.ReactNode;
  confirmDisabled?: boolean;
}

/** The one confirmation surface for every admin action: reason from the fixed list, optional note, confirm. */
export function ReasonDialog({
  open,
  onClose,
  title,
  description,
  reasons,
  confirmLabel,
  tone = "default",
  pending,
  noteRequired,
  noteLabel,
  onConfirm,
  children,
  confirmDisabled,
}: ReasonDialogProps) {
  const formId = useId();
  const { register, handleSubmit, watch, reset, formState } = useForm<ReasonForm>({
    resolver: zodResolver(reasonSchema(reasons, noteRequired)),
    defaultValues: { reason: "", note: "" },
  });
  const note = watch("note") ?? "";

  useEffect(() => {
    if (open) reset({ reason: reasons.length === 1 ? reasons[0] : "", note: "" });
  }, [open, reset, reasons]);

  return (
    <Modal
      open={open}
      onClose={pending ? () => undefined : onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" form={formId} variant={tone === "danger" ? "danger" : "navy"} loading={pending} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={handleSubmit(onConfirm)} className="space-y-4" noValidate>
        {children}
        <Field label="Reason" htmlFor={`${formId}-reason`} required error={formState.errors.reason?.message}>
          <Select id={`${formId}-reason`} invalid={!!formState.errors.reason} {...register("reason")}>
            <option value="">Choose a reason…</option>
            {reasons.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label={noteLabel ?? (noteRequired ? "Written reason" : "Note (optional)")}
          htmlFor={`${formId}-note`}
          required={noteRequired}
          count={{ value: note.length, max: NOTE_MAX }}
          error={formState.errors.note?.message}
        >
          <Textarea id={`${formId}-note`} rows={3} maxLength={NOTE_MAX} invalid={!!formState.errors.note} {...register("note")} />
        </Field>
        <p className="text-caption">This decision applies to this one item only and is written to the audit log.</p>
      </form>
    </Modal>
  );
}
