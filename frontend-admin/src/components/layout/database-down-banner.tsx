"use client";

import { DatabaseZap } from "lucide-react";
import { useUiStore } from "@/stores/ui.store";

/** AP 13: a plain error while the panel database is unreachable. The public app is unaffected. */
export function DatabaseDownBanner() {
  const down = useUiStore((s) => s.databaseDown);
  if (!down) return null;
  return (
    <div role="alert" className="flex items-center gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-800 sm:px-6">
      <DatabaseZap className="h-4 w-4 shrink-0" aria-hidden />
      The panel database cannot be reached. No action can be taken until it answers again. The public app is not affected.
    </div>
  );
}
