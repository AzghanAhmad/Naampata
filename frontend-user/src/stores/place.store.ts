import { create } from "zustand";
import { persist } from "zustand/middleware";
import { CITY_COOKIE_DAYS, COOKIE_NAMES } from "@/constants/cookies";
import { writeCookie } from "@/lib/consent";
import type { SearchPlace } from "@/types/search";

/** "manual": the visitor picked it in the place dialog. "detected": it came from the device location or is the default (Rulebook 4.11.9). */
export type PlaceSource = "manual" | "detected";

interface PlaceState {
  place: SearchPlace;
  source: PlaceSource;
  /** Hand pick by default; pass "detected" for a place found from the device location. */
  setPlace: (p: SearchPlace, source?: PlaceSource) => void;
  /** Back to "Anywhere" (used when a remembered place no longer exists in our database). */
  clearPlace: () => void;
  /** "Back to my area" (R 4.11.9): drops the hand pick, so the detected or home area applies again. */
  backToMyArea: () => void;
}

const ANYWHERE: SearchPlace = { countryCode: "" };

/**
 * The selected place is shared by the header selector, home, search and every discovery screen (R 4.11.1, 4.11.2).
 * Starts at "Anywhere"; never guessed from IP and never asked for on load (PRD-02).
 */
export const usePlaceStore = create<PlaceState>()(
  persist(
    (set) => ({
      place: ANYWHERE,
      source: "detected",
      clearPlace: () => {
        writeCookie(COOKIE_NAMES.city, JSON.stringify(ANYWHERE), CITY_COOKIE_DAYS);
        set({ place: ANYWHERE, source: "detected" });
      },
      backToMyArea: () => {
        writeCookie(COOKIE_NAMES.city, JSON.stringify(ANYWHERE), CITY_COOKIE_DAYS);
        set({ place: ANYWHERE, source: "detected" });
      },
      setPlace: (place, source = "manual") => {
        // Essential cookie, 6 months (B22): the chosen city, so a returning visitor need not pick again.
        writeCookie(COOKIE_NAMES.city, JSON.stringify(place), CITY_COOKIE_DAYS);
        set({ place, source });
      },
    }),
    {
      name: "naampata.place.v2",
      // v3: older builds could remember a place (for example a demo city) that our database never had; start clean.
      // v4: adds `source`; a remembered place was a hand pick.
      version: 4,
      migrate: (old, from) => {
        const prev = (old as { place?: SearchPlace } | undefined)?.place;
        return from >= 3 && prev ? { place: prev, source: "manual" as PlaceSource } : { place: ANYWHERE, source: "detected" as PlaceSource };
      },
      partialize: (s) => ({ place: s.place, source: s.source }),
    },
  ),
);

/** True while a place is chosen by hand: the banner "Viewing [place] · Back to my area" shows only then. */
export const isManualPlace = (s: Pick<PlaceState, "place" | "source">) => s.source === "manual" && !!(s.place.countryCode || s.place.placeName);
