"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Notice } from "@/components/ui";
import { authService } from "@/services/auth.service";
import { env } from "@/config/env";
import { useAuthStep } from "./use-auth-step";
import { authErrorText } from "./errors";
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

type GoogleId = {
  initialize: (cfg: { client_id: string; callback: (r: { credential?: string }) => void; ux_mode?: string }) => void;
  renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
};
const gis = () => (window as unknown as { google?: { accounts?: { id?: GoogleId } } }).google?.accounts?.id;

let gisLoading: Promise<void> | null = null;
function loadGoogleScript(): Promise<void> {
  if (gis()) return Promise.resolve();
  if (!gisLoading) {
    gisLoading = new Promise<void>((resolve, reject) => {
      const el = document.createElement("script");
      el.src = "https://accounts.google.com/gsi/client";
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => {
        gisLoading = null;
        reject(new Error("Google did not load"));
      };
      document.head.appendChild(el);
    });
  }
  return gisLoading;
}

type AppleAuth = {
  init: (cfg: { clientId: string; scope: string; redirectURI: string; usePopup: boolean }) => void;
  signIn: () => Promise<{ authorization: { id_token: string }; user?: { name?: { firstName?: string; lastName?: string } } }>;
};
const appleAuth = () => (window as unknown as { AppleID?: { auth?: AppleAuth } }).AppleID?.auth;

let appleLoading: Promise<void> | null = null;
function loadAppleScript(): Promise<void> {
  if (appleAuth()) return Promise.resolve();
  if (!appleLoading) {
    appleLoading = new Promise<void>((resolve, reject) => {
      const el = document.createElement("script");
      el.src = "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js";
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => {
        appleLoading = null;
        reject(new Error("Apple did not load"));
      };
      document.head.appendChild(el);
    });
  }
  return appleLoading;
}

/**
 * Web shows Email, Google and Apple. With the API on, the official Google button (Google Identity Services) returns an ID token
 * that the API checks before signing in or creating the account. Apple uses Sign in with Apple JS in a popup and the API checks its identity token.
 */
export function ProviderButtons({ returnTo }: { returnTo: string }) {
  const go = useAuthStep();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const slot = useRef<HTMLDivElement>(null);
  const goRef = useRef(go);
  goRef.current = go;

  useEffect(() => {
    if (!env.googleClientId) return;
    let alive = true;
    loadGoogleScript()
      .then(() => {
        const id = gis();
        if (!alive || !slot.current || !id) return;
        id.initialize({
          client_id: env.googleClientId,
          callback: async (r: { credential?: string }) => {
            if (!r.credential) return;
            setError(undefined);
            setBusy(true);
            try {
              goRef.current(await authService.googleSignIn(r.credential), { returnTo });
            } catch (e) {
              setError(authErrorText(e));
            } finally {
              setBusy(false);
            }
          },
        });
        slot.current.innerHTML = "";
        id.renderButton(slot.current, { type: "standard", theme: "outline", size: "large", text: "signin_with", shape: "rectangular", logo_alignment: "center", width: Math.min(400, slot.current.clientWidth || 320) });
      })
      .catch(() => alive && setError("Google sign-in could not load. Check your connection and try again."));
    return () => {
      alive = false;
    };
  }, [returnTo]);

  async function appleClick() {
    setError(undefined);
    setBusy(true);
    try {
      await loadAppleScript();
      const a = appleAuth();
      if (!a) throw new Error("Apple did not load");
      a.init({ clientId: env.appleClientId, scope: "name email", redirectURI: env.appleRedirectUri || window.location.origin + "/", usePopup: true });
      const res = await a.signIn();
      go(await authService.appleSignIn(res.authorization.id_token, res.user?.name), { returnTo });
    } catch (e) {
      // Closing the popup rejects with { error: "popup_closed_by_user" }: not worth an error message.
      const code = (e as { error?: string })?.error;
      if (code === "popup_closed_by_user" || code === "user_cancelled_authorize") return;
      setError(e instanceof Error && e.message === "Apple did not load" ? "Apple sign-in could not load. Check your connection and try again." : authErrorText(e));
    } finally {
      setBusy(false);
    }
  }

  const notConfigured = !env.googleClientId;
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        {notConfigured ? (
          <Button variant="outline" className="h-10 w-full" disabled title="Google sign-in is not set up yet">
            <GoogleMark /> Google
          </Button>
        ) : (
          <div className={busy ? "pointer-events-none opacity-60" : ""}>
            <div ref={slot} className="flex h-10 w-full items-center justify-center overflow-hidden" />
          </div>
        )}
        {!env.appleClientId ? (
          <Button variant="outline" className="h-10 w-full" disabled title="Apple sign-in is not set up yet">
            <AppleMark /> Apple
          </Button>
        ) : (
          <Button variant="outline" className="h-10 w-full" disabled={busy} onClick={appleClick}>
            <AppleMark /> Apple
          </Button>
        )}
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
    </div>
  );
}

/** The official Google button for Settings > Sign-in methods: it hands the ID token to `onCredential` (add Google to the signed-in account). */
export function GoogleAddButton({ onCredential, onError }: { onCredential: (credential: string) => void | Promise<void>; onError?: (message: string) => void }) {
  const slot = useRef<HTMLDivElement>(null);
  const cb = useRef(onCredential);
  cb.current = onCredential;
  const err = useRef(onError);
  err.current = onError;
  useEffect(() => {
    if (!env.googleClientId) return;
    let alive = true;
    loadGoogleScript()
      .then(() => {
        const id = gis();
        if (!alive || !slot.current || !id) return;
        id.initialize({ client_id: env.googleClientId, callback: (r: { credential?: string }) => { if (r.credential) void cb.current(r.credential); } });
        slot.current.innerHTML = "";
        id.renderButton(slot.current, { type: "standard", theme: "outline", size: "medium", text: "continue_with", shape: "rectangular", logo_alignment: "left" });
      })
      .catch(() => alive && err.current?.("Google sign-in could not load. Check your connection and try again."));
    return () => {
      alive = false;
    };
  }, []);
  return <div ref={slot} className="flex h-8 items-center" />;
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
