import { create } from "zustand";
import { geoService } from "@/services/geo.service";
import type { City } from "@/types/geo";

export type LocationPermission = "never" | "not_now" | "granted" | "denied" | "unavailable";
export type LocationDialog = null | "explain" | "denied" | "off" | "rough" | "refused" | "nocity";

interface LocationState {
  permission: LocationPermission;
  /** Only the resolved city is kept; the GPS point itself is dropped at once and never stored (ML 5.3.1). */
  gpsCity: City | null;
  dialog: LocationDialog;
  selectorOpen: boolean;
  set: (patch: Partial<Omit<LocationState, "set">>) => void;
}

export const useLocationStore = create<LocationState>((set) => ({
  permission: "never",
  gpsCity: null,
  dialog: null,
  selectorOpen: false,
  set: (patch) => set(patch),
}));

const ACCURACY_LIMIT_M = 50000; // ML 5.3.2 says 5 km; laptops without GPS report Wi-Fi/IP fixes of tens of km, still good enough to name a city
let pending: ((ok: boolean) => void) | null = null;
const st = () => useLocationStore.getState();

/** True when the browser already holds a refusal. Asks nothing and shows nothing. */
export async function browserLocationDenied() {
  return browserDenied();
}

async function browserDenied() {
  try {
    const r = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
    return r?.state === "denied";
  } catch {
    return false;
  }
}

function readPoint(): Promise<boolean> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) {
      st().set({ permission: "unavailable", dialog: "off" });
      return resolve(false);
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (pos.coords.accuracy > ACCURACY_LIMIT_M) {
          st().set({ dialog: "rough" });
          return resolve(false);
        }
        const city = await geoService.cityForPoint({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        if (!city) {
          st().set({ permission: "granted", dialog: "nocity" });
          return resolve(false);
        }
        st().set({ permission: "granted", gpsCity: city, dialog: null });
        resolve(true);
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) st().set({ permission: "denied", dialog: "refused" });
        else st().set({ permission: "unavailable", dialog: "off" });
        resolve(false);
      },
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
  });
}

/** ML 3.3: NAAMPATA's own explanation first; the browser box only after "Share location". Call only on a real need or a tap. */
export async function requestLocation(): Promise<boolean> {
  const { permission } = st();
  if (permission === "denied" || (await browserDenied())) {
    st().set({ permission: "denied", dialog: "denied" });
    return false;
  }
  if (permission === "granted") return readPoint();
  st().set({ dialog: "explain" });
  return new Promise((resolve) => {
    pending = resolve;
  });
}

export async function confirmShare() {
  st().set({ dialog: null });
  const ok = await readPoint();
  pending?.(ok);
  pending = null;
}

/** "Not now" is not a refusal (ML 3.3.4): the next tap shows the explanation again. */
export function declineShare() {
  st().set({ permission: "not_now", dialog: null, selectorOpen: true });
  pending?.(false);
  pending = null;
}
