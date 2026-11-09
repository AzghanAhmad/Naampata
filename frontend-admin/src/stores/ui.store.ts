"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface UiStore {
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  /** AP 13: the panel database is unreachable; every action is refused until it answers again. */
  databaseDown: boolean;
  setDatabaseDown: (down: boolean) => void;
}

export const useUiStore = create<UiStore>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      databaseDown: false,
      setDatabaseDown: (databaseDown) => set({ databaseDown }),
    }),
    { name: "naampata-admin-ui", partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed }) },
  ),
);
