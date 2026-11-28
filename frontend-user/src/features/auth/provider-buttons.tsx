"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button, Modal, Notice } from "@/components/ui";
import { authService, type MockProviderScenario } from "@/services/auth.service";
import { useMocks } from "@/config/env";
import { useAuthStep } from "./use-auth-step";
import { authErrorText } from "./errors";
import { AL_TEXT } from "@/constants/auth";
import type { Provider } from "@/types/user";

export function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.2 3.5-8.8z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
    </svg>
  );
}

export function AppleMark() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden>
      <path d="M16.4 12.7c0-2.6 2.1-3.8 2.2-3.9a4.8 4.8 0 0 0-3.8-2c-1.6-.2-3.1.9-3.9.9s-2-.9-3.4-.9a5 5 0 0 0-4.2 2.6c-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6s1.8-.8 3.4-.8 2 .8 3.4.8 2.3-1.3 3.1-2.5a11 11 0 0 0 1.4-2.9 4.5 4.5 0 0 1-2.7-4.1zM13.9 5.1A4.4 4.4 0 0 0 15 1.9a4.5 4.5 0 0 0-2.9 1.5 4.2 4.2 0 0 0-1.1 3.1 3.7 3.7 0 0 0 2.9-1.4z" />
    </svg>
  );
}

export const PROVIDER_LABEL: Record<Provider, string> = { GOOGLE: "Google", APPLE: "Apple" };

const SCENARIOS: { value: MockProviderScenario; label: string; hint: string; only?: Provider }[] = [
  { value: "LINKED", label: "Already linked", hint: "AL 3.2 step 2: signs straight in." },
  { value: "EMAIL_MATCH", label: "Email matches an existing account", hint: "AL 3.2 step 3: password and email code, then linked." },
  { value: "NEW", label: "New account", hint: "AL 3.2 step 4: age-and-terms screen." },
  { value: "NEW_NO_NAME", label: "New account, no name sent", hint: "AL 3.2 step 5: also asks for first and last name.", only: "APPLE" },
];

/**
 * Web shows Email · Google · Apple (AL 3 platform table, AL 6.6). The OpenID Connect exchange runs on
 * the API; the browser returns to /provider-callback with a one-time ticket.
 */
export function ProviderButtons({ returnTo }: { returnTo: string }) {
  const go = useAuthStep();
  const status = useQuery({ queryKey: ["auth", "providers"], queryFn: authService.providerStatus, staleTime: 60_000 });
  const [picking, setPicking] = useState<Provider | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  function start(provider: Provider) {
    setError(undefined);
    if (useMocks) return setPicking(provider);
    // NO BACKEND YET: the API has no OAuth, and providerStatus reports both providers unavailable, so this is not reachable.
    if (!status.data?.[provider]) return;
    window.location.href = authService.providerSignInUrl(provider, returnTo);
  }

  async function runMock(scenario: MockProviderScenario) {
    if (!picking) return;
    setBusy(true);
    try {
      const step = await authService.mockProvider(picking, scenario);
      setPicking(null);
      go(step, { returnTo, purpose: "LINK_PROVIDER" });
    } catch (e) {
      setError(authErrorText(e));
      setPicking(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2">
        {(["GOOGLE", "APPLE"] as const).map((p) => {
          // AL 13: a provider outage disables only its button; email + password still works.
          const down = status.data ? !status.data[p] : false;
          return (
            <Button key={p} variant="outline" disabled={down} onClick={() => start(p)} aria-label={down ? `${PROVIDER_LABEL[p]}: ${AL_TEXT.providerDown}` : undefined}>
              {p === "GOOGLE" ? <GoogleMark /> : <AppleMark />}
              {down ? AL_TEXT.providerDown : `Continue with ${PROVIDER_LABEL[p]}`}
            </Button>
          );
        })}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
      {useMocks && (
        <Modal open={!!picking} onClose={() => setPicking(null)} size="sm" title={`Continue with ${picking ? PROVIDER_LABEL[picking] : ""}`} description="Development mock: choose what the provider returns.">
          <ul className="space-y-2">
            {SCENARIOS.filter((s) => !s.only || s.only === picking).map((s) => (
              <li key={s.value}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runMock(s.value)}
                  className="w-full rounded-xl border border-line px-4 py-3 text-left hover:border-brand-500 hover:bg-brand-50 disabled:opacity-50"
                >
                  <span className="block text-sm font-medium text-ink">{s.label}</span>
                  <span className="block text-caption">{s.hint}</span>
                </button>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </div>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 text-caption">
      <span className="h-px flex-1 bg-line" />
      {label}
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}
