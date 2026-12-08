"use client";

import { useEffect, useId, useSyncExternalStore } from "react";

/**
 * Several place selectors can be mounted at once (desktop header, mobile header, the results page). Each one would
 * open its own "Choose a place" box, so two stacked on top of each other. Only the first mounted selector is the
 * host that renders the dialog; when it unmounts the next one takes over.
 */
const mounted: string[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function useDialogHost(): boolean {
  const id = useId();
  useEffect(() => {
    mounted.push(id);
    emit();
    return () => {
      mounted.splice(mounted.indexOf(id), 1);
      emit();
    };
  }, [id]);
  return useSyncExternalStore(subscribe, () => mounted[0] === id, () => false);
}
