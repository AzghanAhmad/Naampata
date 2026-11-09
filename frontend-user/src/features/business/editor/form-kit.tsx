"use client";

import { Button } from "@/components/ui";

export interface StepFormProps<V> {
  defaults: V;
  onSubmit: (values: V) => void;
  busy?: boolean;
  /** Replaces the default Save button (the wizard passes Back / Next). Must contain a submit button. */
  actions?: React.ReactNode;
  isPaid?: boolean;
}

export function FormActions({ busy, actions }: { busy?: boolean; actions?: React.ReactNode }) {
  if (actions) return <>{actions}</>;
  return (
    <div className="flex justify-end border-t border-line pt-4">
      <Button type="submit" loading={busy}>Save changes</Button>
    </div>
  );
}
