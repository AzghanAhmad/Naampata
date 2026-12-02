import { create } from "zustand";
import { persist } from "zustand/middleware";
import { CITY_COOKIE_DAYS, COOKIE_NAMES } from "@/constants/cookies";
import { writeCookie } from "@/lib/consent";
import type { SearchPlace } from "@/types/search";

interface PlaceState {
  place: SearchPlace;
  setPlace: (p: SearchPlace) => void;
  /** Back to "Anywhere" (used when a remembered place no longer exists in our database). */
  clearPlace: () => void;
}

const ANYWHERE: SearchPlace = { countryCode: "" };

/**
 * The selected place is shared by the header selector, home and search.
 * Starts at "Anywhere"; never guessed from IP and never asked for on load (PRD-02).
 */
export const usePlaceStore = create<PlaceState>()(
  persist(
    (set) => ({
      place: ANYWHERE,
      clearPlace: () => {
        writeCookie(COOKIE_NAMES.city, JSON.stringify(ANYWHERE), CITY_COOKIE_DAYS);
        set({ place: ANYWHERE });
      },
      setPlace: (place) => {
        // Essential cookie, 6 months (B22): the chosen city, so a returning visitor need not pick again.
        writeCookie(COOKIE_NAMES.city, JSON.stringify(place), CITY_COOKIE_DAYS);
        set({ place });
      },
    }),
    {
      name: "naampata.place.v2",
      // v3: older builds could remember a place (for example a demo city) that our database never had; start clean.
      version: 3,
      migrate: () => ({ place: ANYWHERE }),
      partialize: (s) => ({ place: s.place }),
    },
  ),
);
