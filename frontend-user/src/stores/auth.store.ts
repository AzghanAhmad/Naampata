import { create } from "zustand";
import type { User } from "@/types/user";
import { roleOf, type AccountRole } from "@/types/user";

interface AuthState {
  user: User | null;
  status: "loading" | "authenticated" | "guest";
  role: AccountRole | null;
  setUser: (user: User | null) => void;
  patchUser: (patch: Partial<User>) => void;
}

/** Global because the header, guards and account pages all read the signed-in identity. */
export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: "loading",
  role: null,
  setUser: (user) => set({ user, status: user ? "authenticated" : "guest", role: user ? roleOf(user) : null }),
  patchUser: (patch) => {
    const current = get().user;
    if (!current) return;
    const user = { ...current, ...patch };
    set({ user, role: roleOf(user) });
  },
}));
