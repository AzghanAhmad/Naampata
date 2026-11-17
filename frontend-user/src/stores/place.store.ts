import { create } from "zustand";
import { persist } from "zustand/middleware";
import { CITY_COOKIE_DAYS, COOKIE_NAMES } from "@/constants/cookies";
import { writeCookie } from "@/lib/consent";
import type { SearchPlace } from "@/types/search";

interface PlaceState {
  place: SearchPlace;
  setPlace: (p: SearchPlace) => void;
}

/**
 * The selected place is shared by the header selector, home and search.
 * Starts at "Anywhere"; never guessed from IP and never asked for on load (PRD-02).
 */
export const usePlaceStore = create<PlaceState>()(
  persist(
    (set) => ({
      place: { countryCode: "" },
      setPlace: (place) => {
        // Essential cookie, 6 months (B22): the chosen city, so a returning visitor need not pick again.
        writeCookie(COOKIE_NAMES.city, JSON.stringify(place), CITY_COOKIE_DAYS);
        set({ place });
      },
    }),
    { name: "naampata.place.v2" },
  ),
);
