"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, MapPin, RotateCw } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui";
import { mapProvider } from "./map-provider";
import { encodePlusCode } from "@/lib/plus-code";

interface MapEmbedProps {
  /** Home-based listings pass area and city only, never the street (ML 5.1.1). */
  address: string;
  plusCode?: string;
  point?: { lat: number; lng: number };
  /** Home-based listings show an approximate area: text query of area and city only, no coordinates, no marker (ML 3.1.3, ML 8.6.2). */
  approximate?: boolean;
}

const MAX_RETRIES = 2; // ML 5.1.2

/**
 * No map ever loads by itself (ML 6.3): a placeholder with the address and a "Show map" button,
 * then Maps Embed. The button wording makes the tap a valid yes in the EU and UK (B23). All provider details live in map-provider.ts.
 */
export function MapEmbed({ address, plusCode, point, approximate }: MapEmbedProps) {
  const [shown, setShown] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retries, setRetries] = useState(0);
  const [offline, setOffline] = useState(false);
  const loaded = useRef(false);
  // The plus code is worked out by our own code from the pin, never fetched (ML 6.5.3). A home-based map uses the shown point.
  const code = approximate ? undefined : plusCode ?? (point ? encodePlusCode(point.lat, point.lng) : undefined);
  // Home-based: area and city text only, never a coordinate (BL 4.4.7).
  // Built only after the tap, so nothing from Google is in the page before it. With no key the keyless embed is used (map-provider.ts).
  const src = shown ? mapProvider.embedUrl(approximate ? { approximate, address } : { plusCode: code, point, address }) : null;

  useEffect(() => {
    if (!shown) return;
    loaded.current = false;
    // The embed gives no load-failure event, so a map that has not reported in by then counts as failed (ML 7.5).
    const t = window.setTimeout(() => { if (!loaded.current) setFailed(true); }, 15000);
    return () => window.clearTimeout(t);
  }, [shown, retries]);

  function show() {
    if (!navigator.onLine) return setOffline(true);
    setOffline(false);
    setFailed(false);
    setShown(true);
  }
  function retry() {
    if (!navigator.onLine) return setOffline(true);
    setOffline(false);
    setFailed(false);
    setRetries((r) => r + 1);
  }

  const unavailable = shown && (failed || !src);
  const showMap = shown && !!src && !failed;
  const outOfRetries = retries >= MAX_RETRIES;
  // A Google error is never shown; failed means address (+ link) only (ML 7.5). A home-based link carries area and city text only.
  const externalOk = Boolean(address) || (!approximate && Boolean(code || point));

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      {showMap ? (
        <iframe
          key={retries}
          title={`Map of ${address}`}
          src={src!}
          className="h-72 w-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          onLoad={() => { loaded.current = true; }}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="flex h-56 flex-col items-center justify-center gap-3 bg-navy-50/60 px-6 text-center">
          <MapPin className="h-6 w-6 text-brand-500" aria-hidden />
          <p className="max-w-sm text-sm text-ink">{address}</p>
          {offline ? (
            <p className="text-meta" role="status">You are offline. The map needs internet.</p>
          ) : unavailable ? (
            <>
              <p className="text-meta" role="status">The map could not load. Here is the address.</p>
              {!!src && !outOfRetries && (
                <Button variant="outline" size="sm" onClick={retry}>
                  <RotateCw className="h-4 w-4" /> Retry
                </Button>
              )}
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={show}>Show map · the map service may set its own cookies</Button>
          )}
          {approximate && !unavailable && <p className="text-caption">Approximate area</p>}
        </div>
      )}
      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
        {/* The plus code goes into the map query only; it is never printed (ML 3.1.3). */}
        <p className="text-caption">{approximate && showMap ? "Approximate area" : address}</p>
        {externalOk && (
          <a href={mapProvider.openExternalUrl(approximate ? { address } : { plusCode: code, point, address })} target="_blank" rel="nofollow noopener noreferrer" className={buttonClasses("ghost", "sm")}>
            Open in Google Maps <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}
