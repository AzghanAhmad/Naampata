"use client";

import { Siren } from "lucide-react";
import type { EmergencyState } from "@/types/setting";

/** AP 4.1: a red bar while any emergency switch is on, or marketing email is paused by the brake. */
export function EmergencyBar({ state }: { state: EmergencyState }) {
  const on: string[] = [];
  if (state.chatPaused) on.push("Chat sending is paused");
  if (state.adminLoginsPaused) on.push("New admin logins are paused");
  if (state.marketingPausedByBrake) on.push("Marketing email paused by spam complaints — restart by hand");
  else if (state.marketingPaused) on.push("Marketing email is paused");
  if (on.length === 0) return null;
  return (
    <div role="alert" className="mb-6 flex items-start gap-3 rounded-2xl bg-danger px-5 py-3.5 text-white shadow-card">
      <Siren className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <div className="text-sm">
        <p className="font-semibold">Emergency switch on</p>
        <p className="opacity-90">{on.join(" · ")}</p>
      </div>
    </div>
  );
}
