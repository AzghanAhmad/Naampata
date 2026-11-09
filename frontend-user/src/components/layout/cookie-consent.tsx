"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui";

const KEY = "naampata.cookieConsent";

type Choice = "essential" | "all";

export function readCookieChoice(): Choice | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "essential" || v === "all" ? v : null;
  } catch {
    return null;
  }
}

function save(choice: Choice) {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    /* storage unavailable: the banner just shows again next visit */
  }
  window.dispatchEvent(new Event("naampata:cookie-choice"));
}

/**
 * BL 3.19: shown where the law requires one, never blocks the page, non-essential defaults to OFF,
 * and the choice stays changeable from the footer link.
 * TODO(spec): "where the law requires" must come from the API (visitor region); until then it shows everywhere.
 */
export function CookieConsent() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const sync = () => setOpen(readCookieChoice() === null);
    const reopen = () => setOpen(true);
    sync();
    window.addEventListener("naampata:cookie-reopen", reopen);
    window.addEventListener("naampata:cookie-choice", sync);
    return () => {
      window.removeEventListener("naampata:cookie-reopen", reopen);
      window.removeEventListener("naampata:cookie-choice", sync);
    };
  }, []);

  if (!open) return null;
  return (
    <div role="region" aria-label="Cookie choices" className="fixed inset-x-0 bottom-0 z-40 p-3 sm:p-4">
      <div className="container-page">
        <div className="ml-auto flex max-w-2xl animate-slide-up flex-col gap-3 rounded-2xl border border-line bg-surface p-4 shadow-overlay sm:flex-row sm:items-center">
          <p className="text-sm text-muted">
            NAAMPATA uses only essential cookies (sign-in, your chosen city, this choice). No ads, no trackers.{" "}
            <Link href="/cookies" className="font-medium text-ink underline">Cookie Policy</Link>
          </p>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" onClick={() => { save("essential"); setOpen(false); }}>Essential only</Button>
            <Button size="sm" onClick={() => { save("all"); setOpen(false); }}>Accept all</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CookieSettingsLink() {
  return (
    <button type="button" className="text-sm hover:text-white" onClick={() => window.dispatchEvent(new Event("naampata:cookie-reopen"))}>
      Cookie settings
    </button>
  );
}
