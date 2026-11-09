"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Modal } from "@/components/ui";
import { confirmShare, declineShare, useLocationStore } from "@/stores/location.store";

let hostId: symbol | null = null;

/**
 * NAAMPATA's own explanation comes before the browser's box (ML 3.3). Several selectors can be on screen
 * (desktop and mobile header), so only the first mounted one renders the dialogs.
 */
export function LocationDialogs() {
  const id = useRef(Symbol("location-dialogs"));
  const [host, setHost] = useState(false);
  const { dialog, set } = useLocationStore();

  useEffect(() => {
    const me = id.current;
    if (!hostId) {
      hostId = me;
      setHost(true);
    }
    return () => {
      if (hostId === me) hostId = null;
    };
  }, []);

  if (!host || !dialog) return null;
  const close = () => set({ dialog: null });
  const pickCity = () => set({ dialog: null, selectorOpen: true });

  if (dialog === "explain") {
    return (
      <Modal open onClose={declineShare} title="Use your location?" description="Share your location to see what is near you. You can pick a city instead.">
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={declineShare}>Not now</Button>
          <Button onClick={() => void confirmShare()}>Share location</Button>
        </div>
      </Modal>
    );
  }

  const copy: Record<Exclude<typeof dialog, "explain">, string> = {
    // ML 3.3.3: shown on every later tap, never the browser box again.
    denied: "Location is off for NAAMPATA. Turn it on in Settings, or pick a city.",
    refused: "No problem. Pick your place instead.",
    off: "Location is off on your phone. Turn it on in Settings, or pick a city.",
    rough: "We could not place you accurately. Please pick your place.",
    // TODO(spec): no wording for a point that matches no city; the rough-location line is reused.
    nocity: "We could not place you accurately. Please pick your place.",
  };
  return (
    <Modal open onClose={close} title="Location" description={copy[dialog]}>
      <div className="space-y-3">
        {dialog === "denied" && (
          // In a browser there is no settings page to open, so the button is a line of text (ML 3.3.3).
          <p className="text-sm text-muted">Allow location for naampata.com in your browser settings.</p>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close}>Close</Button>
          <Button onClick={pickCity}>Pick a city</Button>
        </div>
      </div>
    </Modal>
  );
}
