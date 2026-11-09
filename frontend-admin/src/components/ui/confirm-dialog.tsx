"use client";

import { AlertTriangle, Info } from "lucide-react";
import { Modal } from "./overlay";
import { Button } from "./button";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: React.ReactNode;
  confirmLabel?: string;
  tone?: "danger" | "default";
  loading?: boolean;
  confirmDisabled?: boolean;
  children?: React.ReactNode;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  tone = "default",
  loading,
  confirmDisabled,
  children,
}: ConfirmDialogProps) {
  const danger = tone === "danger";
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={
        <span className="flex items-center gap-2.5">
          <span className={danger ? "rounded-lg bg-red-50 p-1.5 text-danger" : "rounded-lg bg-navy-50 p-1.5 text-navy-700"}>
            {danger ? <AlertTriangle className="h-4 w-4" /> : <Info className="h-4 w-4" />}
          </span>
          {title}
        </span>
      }
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant={danger ? "danger" : "navy"} onClick={onConfirm} loading={loading} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {description && <div className="text-body text-muted">{description}</div>}
      {children && <div className={description ? "mt-4" : undefined}>{children}</div>}
    </Modal>
  );
}
