"use client";

import { useMocks } from "@/config/env";
import { MOCK_PASSWORD, MOCK_RECOVERY_CODE, MOCK_TOTP } from "@/services/mock/people";

const DEMO = [
  { email: "super@naampata.com", role: "Super Admin (first; has recovery code)" },
  { email: "moderator@naampata.com", role: "Content Moderator" },
  { email: "lists@naampata.com", role: "List Manager" },
  { email: "csam@naampata.com", role: "CSAM Reviewer" },
  { email: "support@naampata.com", role: "Support Agent" },
  { email: "operator@naampata.com", role: "Solo operator (all five roles)" },
];

/** Shown only while running on mock data. */
export function DemoAccounts() {
  if (!useMocks) return null;
  return (
    <details className="rounded-2xl border border-dashed border-line bg-surface/60 p-4 text-sm">
      <summary className="cursor-pointer font-medium text-ink">Demo accounts (mock data only)</summary>
      <dl className="mt-3 space-y-1 text-xs">
        <div className="flex justify-between gap-2"><dt className="text-muted">Password (all)</dt><dd className="font-mono">{MOCK_PASSWORD}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-muted">Authenticator code</dt><dd className="font-mono">{MOCK_TOTP}</dd></div>
        <div className="flex justify-between gap-2"><dt className="text-muted">Recovery code</dt><dd className="font-mono">{MOCK_RECOVERY_CODE}</dd></div>
      </dl>
      <ul className="mt-3 space-y-1 border-t border-line pt-3 text-xs">
        {DEMO.map((d) => (
          <li key={d.email} className="flex flex-wrap justify-between gap-2">
            <span className="font-mono">{d.email}</span>
            <span className="text-muted">{d.role}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 border-t border-line pt-3 text-xs text-muted">Invitation link demo: <span className="font-mono">/invite/invite-ashley</span></p>
    </details>
  );
}
