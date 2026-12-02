"use client";

import { Notice } from "@/components/ui";
import { useMocks } from "@/config/env";

/** Shown on a screen whose data the platform does not record yet, outside demo mode: the screen is empty on purpose, never filled with samples. */
export function NoSourceNotice({ what }: { what: string }) {
  if (useMocks) return null;
  return (
    <Notice tone="info" title="Nothing feeds this queue yet" className="mb-5">
      {what} Until it does, this list stays empty and no sample items are shown.
    </Notice>
  );
}
