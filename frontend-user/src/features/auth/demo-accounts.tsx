"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button, Checkbox } from "@/components/ui";
import { authService, setMockProviderDown } from "@/services/auth.service";
import { demoUsers, mockAuthTriggers, type DemoKey } from "@/services/mock/account.data";
import { useMocks } from "@/config/env";
import { useAuthStep } from "./use-auth-step";

const DEMOS: { key: DemoKey; label: string }[] = [
  { key: "consumer", label: "Active account" },
  { key: "owner", label: "Business owner" },
  { key: "unverified", label: "Unverified (read-only)" },
  { key: "restricted", label: "Restricted" },
  { key: "googleOnly", label: "Google only, no password" },
  { key: "appleRelay", label: "Apple relay, undeliverable" },
  { key: "pending", label: "Deletion pending" },
  { key: "leaked", label: "Leaked password" },
];

/** Development only: preview every AL account state and error without a backend. */
export function DemoAccounts({ returnTo }: { returnTo: string }) {
  const go = useAuthStep();
  const qc = useQueryClient();
  const [down, setDown] = useState({ GOOGLE: false, APPLE: false });
  if (!useMocks) return null;

  async function signInAs(key: DemoKey) {
    const step = await authService.mockSignInAs(key);
    go(step, { returnTo: key === "owner" && returnTo === "/account" ? "/account/business" : returnTo });
  }

  function toggle(p: "GOOGLE" | "APPLE", value: boolean) {
    setMockProviderDown(p, value);
    setDown((d) => ({ ...d, [p]: value }));
    void qc.invalidateQueries({ queryKey: ["auth", "providers"] });
  }

  return (
    <details className="rounded-xl border border-dashed border-line bg-canvas p-4">
      <summary className="cursor-pointer text-caption font-medium tracking-wide uppercase">Development preview</summary>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {DEMOS.map((d) => (
          <Button key={d.key} variant="secondary" size="sm" className="justify-start" onClick={() => signInAs(d.key)} title={demoUsers[d.key].email}>
            {d.label}
          </Button>
        ))}
      </div>
      <ul className="mt-4 space-y-1 text-caption">
        <li>Sign in with any demo email (e.g. {demoUsers.consumer.email}) and any 8+ character password.</li>
        <li>Password {mockAuthTriggers.wrongPassword}: wrong password; 5 failures in 15 minutes lock the account.</li>
        <li>Code {mockAuthTriggers.wrongCode}: wrong code (5 tries kill it) · {mockAuthTriggers.expiredCode}: expired · any other 6 digits work.</li>
        <li>{mockAuthTriggers.lockedEmail}: locked · {mockAuthTriggers.blockedEmail}: sign-in blocked · {mockAuthTriggers.takenEmail} on Join: no code works.</li>
        <li>{mockAuthTriggers.delayedEmail} on Join: code delayed · @{mockAuthTriggers.disposableDomains[0]}: disposable · password {mockAuthTriggers.commonPassword}: too common.</li>
        <li>Add ?legalNotice=1 to any /account URL to preview the legal change notice.</li>
        <li>Name &quot;{mockAuthTriggers.blockedName}&quot;: fails moderation · /undo-email?token={mockAuthTriggers.undoExpiredToken}: expired link.</li>
      </ul>
      <div className="mt-3 flex flex-wrap gap-4">
        <Checkbox id="mock-google-down" label="Google down" checked={down.GOOGLE} onChange={(e) => toggle("GOOGLE", e.target.checked)} />
        <Checkbox id="mock-apple-down" label="Apple down" checked={down.APPLE} onChange={(e) => toggle("APPLE", e.target.checked)} />
      </div>
    </details>
  );
}
