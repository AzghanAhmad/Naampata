"use client";

import { useState } from "react";
import { Button, Notice } from "@/components/ui";
import { OtpInput } from "@/components/forms/otp-input";
import { QrCode } from "@/components/forms/qr-code";
import type { TwoFactorSetup } from "@/types/admin";

/** The manual key in groups of four, easier to type than one long string. */
function grouped(secret: string): string {
  return secret.replace(/\s+/g, "").replace(/(.{4})/g, "$1 ").trim();
}

/**
 * Authenticator enrolment: a QR code to scan, a collapsed "can't scan?" block with the manual key, and the first 6-digit
 * code that proves the app is set up. The secret is shown from memory only; it is never logged or stored.
 */
export function TwoFactorEnrol({
  setup,
  intro,
  submitLabel,
  pending,
  locked,
  invalid,
  onSubmit,
}: {
  setup: TwoFactorSetup;
  intro: string;
  submitLabel: string;
  pending: boolean;
  locked?: boolean;
  invalid: boolean;
  onSubmit: (code: string) => void;
}) {
  const [code, setCode] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (code.length === 6) onSubmit(code);
      }}
      className="space-y-5"
    >
      <Notice tone="info">{intro}</Notice>
      <QrCode value={setup.otpauthUrl} label="Authenticator setup QR code" />
      <details className="rounded-xl border border-line px-3.5 py-2.5 text-sm">
        <summary className="cursor-pointer font-medium text-ink">Can&rsquo;t scan the code?</summary>
        <p className="mt-2 text-meta">In your authenticator app choose &ldquo;enter a setup key&rdquo;, then type this key. It is shown only now.</p>
        <p className="mt-2 rounded-lg border border-dashed border-navy-600 bg-navy-50 p-3 text-center font-mono tracking-widest select-all">{grouped(setup.secret)}</p>
      </details>
      <OtpInput value={code} onChange={setCode} onComplete={onSubmit} invalid={invalid} disabled={pending || locked} />
      <Button type="submit" variant="navy" size="lg" className="w-full" loading={pending} disabled={code.length !== 6 || locked}>
        {submitLabel}
      </Button>
    </form>
  );
}
