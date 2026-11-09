import { create } from "zustand";

/** PRD-02 5.5.5: "Not now" keeps the account read-only for this visit; it is never a lockout. */
export const useLegalStore = create<{ readOnly: boolean; setReadOnly: (v: boolean) => void }>((set) => ({
  readOnly: false,
  setReadOnly: (readOnly) => set({ readOnly }),
}));
