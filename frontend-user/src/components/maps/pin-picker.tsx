"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Crosshair, MapPin, RotateCw } from "lucide-react";
import { Button, Notice } from "@/components/ui";
import { mapProvider } from "@/components/maps/map-provider";

/**
 * Web pin screen (BL Step 5, ML 6.5.2). Maps JavaScript is loaded ONLY here, lazily, on demand.
 * Never Geocoding or Places (BL 4.0.1). Import with next/dynamic from pages that use it.
 */

export interface LatLng {
  lat: number;
  lng: number;
}

/* Minimal typing of the parts of Maps JavaScript we use (no @types/google.maps dependency). */
interface GMap {
  getZoom(): number | undefined;
  setZoom(z: number): void;
  panTo(p: LatLng): void;
  addListener(ev: string, fn: () => void): void;
}
interface GMarker {
  getPosition(): { lat(): number; lng(): number } | null | undefined;
  setPosition(p: LatLng): void;
  addListener(ev: string, fn: () => void): void;
}
interface GoogleMapsNS {
  maps: {
    Map: new (el: HTMLElement, opts: Record<string, unknown>) => GMap;
    Marker: new (opts: Record<string, unknown>) => GMarker;
  };
}
declare global {
  interface Window {
    google?: GoogleMapsNS;
    __naampataMapsReady?: () => void;
  }
}

/**
 * PIN_MAP_LOADS_PER_DAY is 20, or 10 for an account younger than 7 days (ML 6.10). The server is the authority; this
 * counter only stops the page loading Maps JavaScript once the limit is known to be reached.
 */
const PIN_SCREEN_LIMIT = 20;
function pinScreenAllowed(young: boolean) {
  try {
    const key = `naampata.pinScreen.${new Date().toISOString().slice(0, 10)}`;
    const n = Number(localStorage.getItem(key) ?? 0);
    if (n >= (young ? PIN_SCREEN_LIMIT / 2 : PIN_SCREEN_LIMIT)) return false;
    localStorage.setItem(key, String(n + 1));
  } catch {
    /* storage unavailable: let the server decide */
  }
  return true;
}

const MIN_ZOOM = 16; // PIN_MIN_ZOOM, FIXED (BL 4.5.5)
let loader: Promise<GoogleMapsNS> | null = null;

function loadMaps(): Promise<GoogleMapsNS> {
  if (window.google?.maps) return Promise.resolve(window.google);
  if (loader) return loader;
  const url = mapProvider.javascriptApiUrl();
  if (!url) return Promise.reject(new Error("NO_KEY"));
  loader = new Promise<GoogleMapsNS>((resolve, reject) => {
    window.__naampataMapsReady = () => (window.google ? resolve(window.google) : reject(new Error("LOAD_FAILED")));
    const s = document.createElement("script");
    s.src = `${url}&callback=__naampataMapsReady`;
    s.async = true;
    s.onerror = () => {
      loader = null;
      s.remove();
      reject(new Error("LOAD_FAILED"));
    };
    document.head.appendChild(s);
  });
  return loader;
}

export interface PinPickerProps {
  /** City centre from NAAMPATA's own city table (BL 4.5.4). */
  center: LatLng;
  initial?: LatLng;
  addressText: string;
  onSave: (pin: LatLng) => void;
  saving?: boolean;
  /** Rendered instead of the map when it fails to load (BL 4.5.14); receives a retry callback. */
  fallback?: (retry: () => void) => React.ReactNode;
}

export default function PinPicker({ center, initial, addressText, onSave, saving, fallback }: PinPickerProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<GMap | null>(null);
  const marker = useRef<GMarker | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [pin, setPin] = useState<LatLng | null>(initial ?? null);
  const [moved, setMoved] = useState(false);
  const [zoom, setZoom] = useState(initial ? MIN_ZOOM : 13);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [limited, setLimited] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    // TODO(spec): the account's age comes from the signed-in user; the 7-day halving is also applied by the server (Rulebook 7.6.1).
    if (attempt === 0 && !pinScreenAllowed(false)) { setLimited(true); return; }
    if (!navigator.onLine) { setStatus("failed"); return; }
    loadMaps()
      .then((g) => {
        if (cancelled || !el.current) return;
        const start = initial ?? center;
        map.current = new g.maps.Map(el.current, { center: start, zoom: initial ? MIN_ZOOM : 13, streetViewControl: false, mapTypeControl: false, fullscreenControl: false });
        marker.current = new g.maps.Marker({ position: start, map: map.current, draggable: true });
        marker.current.addListener("dragend", () => {
          const p = marker.current?.getPosition();
          if (p) { setPin({ lat: p.lat(), lng: p.lng() }); setMoved(true); }
        });
        map.current.addListener("zoom_changed", () => setZoom(map.current?.getZoom() ?? 0));
        setStatus("ready");
      })
      .catch(() => !cancelled && setStatus("failed"));
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const useMyLocation = useCallback(() => {
    if (!("geolocation" in navigator)) return setGeoMsg("We could not get your location. Drag the pin instead.");
    setGeoMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPin(p);
        setMoved(true);
        marker.current?.setPosition(p);
        map.current?.panTo(p);
        map.current?.setZoom(Math.max(MIN_ZOOM, map.current.getZoom() ?? 0));
      },
      () => setGeoMsg("We could not get your location. Drag the pin instead."),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }, []);

  // TODO(spec): the daily-limit message is written in BL 4.21.3, which is not in the specs provided.
  if (limited) return <Notice tone="warning" title="You have opened the pin map too many times today. Try again tomorrow.">Your pin is unchanged.</Notice>;
  if (status === "failed" && fallback) return <>{fallback(() => setAttempt((a) => a + 1))}</>;
  if (status === "failed") {
    return (
      <Notice tone="warning" title="We can't load the map right now." action={<Button variant="outline" size="sm" onClick={() => setAttempt((a) => a + 1)}><RotateCw className="h-4 w-4" />Retry</Button>}>
        {addressText}
      </Notice>
    );
  }

  const zoomOk = zoom >= MIN_ZOOM;
  const canSave = !!pin && (moved || !!initial) && zoomOk;
  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-2xl border border-line">
        <div ref={el} className="h-80 w-full bg-canvas sm:h-96" aria-label="Map. Drag the pin to your exact location." />
        {status === "loading" && <div className="absolute inset-0 flex items-center justify-center bg-canvas text-meta">Loading map…</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={useMyLocation} disabled={status !== "ready"}><Crosshair className="h-4 w-4" />Use my current location</Button>
        {!moved && !initial && (
          <Button variant="ghost" size="sm" disabled={status !== "ready"} onClick={() => { const p = marker.current?.getPosition(); if (p) { setPin({ lat: p.lat(), lng: p.lng() }); setMoved(true); } }}>
            The pin is in the right place
          </Button>
        )}
      </div>
      {geoMsg && <p className="text-caption">{geoMsg}</p>}
      {!zoomOk && <p className="text-sm text-amber-800">Zoom in and place the pin on your exact shop.</p>}
      <Button onClick={() => pin && onSave(pin)} disabled={!canSave} loading={saving}><MapPin className="h-4 w-4" />Save pin</Button>
      {!canSave && <p className="text-caption">Save turns on once the pin is moved or confirmed and the map is zoomed in close.</p>}
    </div>
  );
}
