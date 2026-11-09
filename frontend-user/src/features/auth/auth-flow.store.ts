"use client";

import { useEffect, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { CodeChallenge } from "@/services/auth.service";
import type { DeletionStatus, Provider } from "@/types/user";

export type CodeFlowPurpose = "JOIN" | "SIGN_IN" | "VERIFY_EMAIL" | "LINK_PROVIDER";

export type AuthFlow =
  | { kind: "CODE"; purpose: CodeFlowPurpose; challenge: CodeChallenge; returnTo: string }
  | { kind: "FORCED_PASSWORD"; token: string; returnTo: string }
  | { kind: "RECOVER"; recoveryToken: string; deletion: DeletionStatus; returnTo: string }
  | { kind: "LINK"; linkToken: string; provider: Provider; maskedEmail: string; hasPassword: boolean; returnTo: string }
  | { kind: "CONSENT"; pendingToken: string; provider: Provider; needsName: boolean; returnTo: string };

export interface JoinDraft {
  email: string;
  firstName: string;
  lastName: string;
  marketingOptIn: boolean;
}

interface AuthFlowState {
  flow: AuthFlow | null;
  /** Lets "Change email" on the code screen go back with the form refilled (AL 4.2). Never holds a password. */
  joinDraft: JoinDraft | null;
  signInEmail: string | null;
  setFlow: (flow: AuthFlow | null) => void;
  setJoinDraft: (draft: JoinDraft | null) => void;
  setSignInEmail: (email: string | null) => void;
  clear: () => void;
}

/**
 * Multi-step sign-in state. Kept in sessionStorage — never in the URL — so emails and one-time
 * tokens stay out of links, history and logs.
 */
export const useAuthFlowStore = create<AuthFlowState>()(
  persist(
    (set) => ({
      flow: null,
      joinDraft: null,
      signInEmail: null,
      setFlow: (flow) => set({ flow }),
      setJoinDraft: (joinDraft) => set({ joinDraft }),
      setSignInEmail: (signInEmail) => set({ signInEmail }),
      clear: () => set({ flow: null, joinDraft: null, signInEmail: null }),
    }),
    { name: "naampata.auth-flow", storage: createJSONStorage(() => sessionStorage), skipHydration: true },
  ),
);

/** Reads the flow after hydrating from sessionStorage on the client, so server and client first renders match. */
export function useAuthFlow() {
  const state = useAuthFlowStore();
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    let alive = true;
    Promise.resolve(useAuthFlowStore.persist.rehydrate()).finally(() => alive && setHydrated(true));
    return () => {
      alive = false;
    };
  }, []);
  return { ...state, hydrated };
}
