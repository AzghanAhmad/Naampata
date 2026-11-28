"use client";

import { create } from "zustand";
import type { AdminSession } from "@/types/admin";
import type { PermissionKey } from "@/types/permission";

interface SessionStore {
  session: AdminSession | null;
  /** True once the session was restored from the API (or found missing) after a page load. */
  hydrated: boolean;
  setHydrated: () => void;
  setSession: (session: AdminSession) => void;
  clear: () => void;
}

/**
 * Who is signed in, for the UI to render. It is deliberately NOT persisted: the tokens held by `authTokens`
 * are the proof of login, and the shell restores this store from GET /auth/admin/me on every load, so a stale or
 * hand-edited browser store can never make the panel look signed in. The API checks every call regardless.
 */
export const useSessionStore = create<SessionStore>()((set) => ({
  session: null,
  hydrated: false,
  setHydrated: () => set({ hydrated: true }),
  setSession: (session) => set({ session, hydrated: true }),
  clear: () => set({ session: null }),
}));

/** One shared instance: a selector must return a stable value or React re-renders forever. */
const NO_PERMISSIONS: PermissionKey[] = [];

export function effectivePermissions(state: Pick<SessionStore, "session">): PermissionKey[] {
  return state.session?.permissions ?? NO_PERMISSIONS;
}

/** Name of the role whose key is used, for the audit log's "role used" column (AP 2.4). */
export function roleUsedFor(state: Pick<SessionStore, "session">): string {
  return state.session?.roleNames[0] ?? "—";
}
