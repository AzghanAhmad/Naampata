import { useSessionStore, roleUsedFor } from "@/stores/session.store";

export function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3_600_000).toISOString();
}

export function daysAgo(d: number): string {
  return hoursAgo(d * 24);
}

export function hoursFromNow(h: number): string {
  return new Date(Date.now() + h * 3_600_000).toISOString();
}

/** Small deterministic generator so mock data looks the same on every reload. */
export function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function pick<T>(rand: () => number, list: readonly T[]): T {
  return list[Math.floor(rand() * list.length)];
}

export function int(rand: () => number, min: number, max: number): number {
  return Math.floor(rand() * (max - min + 1)) + min;
}

let idSeq = 1000;
export function nextId(prefix: string): string {
  idSeq += 1;
  return `${prefix}-${idSeq}`;
}

export interface Actor {
  id: string;
  name: string;
  roleUsed: string;
}

/** The admin performing a mock action, read from the session store. */
export function currentActor(): Actor {
  const state = useSessionStore.getState();
  return {
    id: state.session?.adminId ?? "unknown",
    name: state.session?.name ?? "Unknown admin",
    roleUsed: roleUsedFor(state),
  };
}

export function matches(haystack: (string | null | undefined)[], q: string | undefined): boolean {
  if (!q) return true;
  const needle = q.trim().toLowerCase();
  return haystack.some((h) => h?.toLowerCase().includes(needle));
}

export const FIRST_NAMES = ["Emily", "Michael", "Sarah", "David", "Jessica", "Chris", "Ashley", "Ryan", "Megan", "Jason", "Lauren", "Kevin", "James", "Amanda", "Brian", "Nicole", "Tyler", "Rachel", "Justin", "Hannah"] as const;
export const LAST_NAMES = ["Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Martinez", "Wilson", "Anderson", "Walker", "Thomas", "Moore", "Clark"] as const;
export { CITIES } from "@/constants/geo";
