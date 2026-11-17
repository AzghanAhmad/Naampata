"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui";
import { readCookieChoice, saveCookieChoice } from "@/lib/consent";
import { setReferralCookieAfterConsent } from "@/features/affiliate/referral-cookie"; // 90 = AFFILIATE_LINK_DAYS; the API serves the live value (AF 6.5)


/**
 * BL 3.19: shown where the law requires one, never blocks the page, non-essential defaults to OFF,
 * and the choice stays changeable from the footer link.
 * TODO(spec): "where the law requires" must come from the API (visitor region); until then it shows everywhere.
 */
export function CookieConsent() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const sync = () => setOpen(readCookieChoice() === null);
    // B21: the footer link reopens the banner and switches both non-essential cookies off until the visitor says yes again.
    const reopen = () => { saveCookieChoice("essential"); setOpen(true); };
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
            Essential cookies keep you signed in and remember your city and this choice. Two more (affiliate referral, visitor counting) are set only if you accept. No ads at launch, no trackers.{" "}
            <Link href="/cookies" className="font-medium text-ink underline">Cookie Policy</Link>
          </p>
          <div className="flex shrink-0 gap-2">
            <Button variant="outline" size="sm" onClick={() => { saveCookieChoice("essential"); setOpen(false); }}>Essential only</Button>
            <Button size="sm" onClick={() => { saveCookieChoice("all"); setReferralCookieAfterConsent(true, 90); setOpen(false); }}>Accept</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function CookieSettingsLink() {
  return (
    <button type="button" className="hover:text-white" onClick={() => window.dispatchEvent(new Event("naampata:cookie-reopen"))}>
      Cookie settings
    </button>
  );
}
