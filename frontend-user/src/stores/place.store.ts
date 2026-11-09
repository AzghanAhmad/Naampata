import { create } from "zustand";
import { persist } from "zustand/middleware";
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
      setPlace: (place) => set({ place }),
    }),
    { name: "naampata.place.v2" },
  ),
);
