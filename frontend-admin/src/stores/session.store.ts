"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { AdminSession, RolePreview } from "@/types/admin";
import type { PermissionKey } from "@/types/permission";

interface SessionStore {
  session: AdminSession | null;
  preview: RolePreview | null;
  hydrated: boolean;
  setHydrated: () => void;
  setSession: (session: AdminSession) => void;
  setPreview: (preview: RolePreview | null) => void;
  clear: () => void;
}

/**
 * Who is signed in. The real API keeps the session in an HttpOnly cookie (TS 6.10);
 * this store only mirrors the identity and keys so the UI can render.
 */
export const useSessionStore = create<SessionStore>()(
  persist(
    (set) => ({
      session: null,
      preview: null,
      hydrated: false,
      setHydrated: () => set({ hydrated: true }),
      setSession: (session) => set({ session, preview: null }),
      setPreview: (preview) => set({ preview }),
      clear: () => set({ session: null, preview: null }),
    }),
    {
      name: "naampata-admin-session",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ session: s.session, preview: s.preview }),
      // Runs synchronously inside create(), so it must not reference useSessionStore itself.
      onRehydrateStorage: () => (state) => state?.setHydrated(),
    },
  ),
);

/** One shared instance: a selector must return a stable value or React re-renders forever. */
const NO_PERMISSIONS: PermissionKey[] = [];

export function effectivePermissions(state: Pick<SessionStore, "session" | "preview">): PermissionKey[] {
  if (!state.session) return NO_PERMISSIONS;
  return state.preview ? state.preview.permissions : state.session.permissions;
}

/** Name of the role whose key is used, for the audit log's "role used" column (AP 2.4). */
export function roleUsedFor(state: Pick<SessionStore, "session" | "preview">): string {
  if (!state.session) return "—";
  return state.preview ? state.preview.roleName : state.session.roleNames[0] ?? "—";
}
