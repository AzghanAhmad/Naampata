"use client";

import Link from "next/link";
import { ScrollText } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui";

export type LegalChange = { title: string; slug: string; summary: string };

/**
 * PRD-02 5.5.3-5.5.5: full-screen notice shown to a signed-in person after a MATERIAL change.
 * "Not now" means read-only use, never a lockout; "Delete my account" starts the normal deletion flow (5.5.4).
 */
export function LegalChangeNotice({ change, onAccept, onNotNow, busy }: { change: LegalChange; onAccept: () => void; onNotNow: () => void; busy?: boolean }) {
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="legal-change-title" className="fixed inset-0 z-[100] flex items-center justify-center bg-white p-6">
      <div className="w-full max-w-md text-center">
        <ScrollText className="mx-auto h-10 w-10 text-brand-600" aria-hidden />
        <h1 id="legal-change-title" className="mt-4 text-page-title">We updated our {change.title}</h1>
        <p className="mt-2 text-meta">{change.summary}</p>
        <p className="mt-2 text-sm">
          <Link href={`/${change.slug}`} target="_blank" className="font-medium text-brand-600 hover:underline">Read the {change.title}</Link>
        </p>
        <div className="mt-8 flex flex-col gap-2">
          <Button size="lg" loading={busy} onClick={onAccept}>Accept</Button>
          <Button size="lg" variant="outline" disabled={busy} onClick={onNotNow}>Not now</Button>
          <ButtonLink href="/account/settings#delete" variant="ghost">Delete my account</ButtonLink>
        </div>
        <p className="mt-4 text-caption">If you choose Not now, you can look around but cannot post, edit, message, review or buy until you accept. Report, Block and Appeal still work.</p>
      </div>
    </div>
  );
}
