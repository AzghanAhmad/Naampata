import { randomUUID } from "crypto";
import { CODE_MAX_ATTEMPTS, CODE_PER_HOUR, CODE_TTL_MS, RESEND_COOLDOWN_MS } from "./auth.constants";

export type CodeFailure = "CODE_INVALID" | "CODE_EXPIRED" | "CODE_TOO_MANY_TRIES" | "RATE_LIMITED";

/** Thrown by the helper; the service turns it into the HTTP error with the same wording as a real challenge. */
export class FakeChallengeError extends Error {
  constructor(public readonly failure: CodeFailure) {
    super(failure);
  }
}

interface Entry {
  email: string;
  createdAt: number;
  sends: number[];
  attempts: number;
}

const MAX_ENTRIES = 5000;

/**
 * Challenges that look real but have no code behind them: used when a join uses an email that already has an
 * account, and when forgot-password gets an unknown email. They answer wrong codes, tries, expiry and resend
 * limits like a real challenge, so a visitor cannot tell the two apart (AL edge cases: nobody learns who is
 * registered). Held in memory: a restart only makes an old fake challenge read as an expired code.
 */
export class FakeChallenges {
  private readonly entries = new Map<string, Entry>();

  create(email = "", sends: number[] = [Date.now()]): string {
    if (this.entries.size >= MAX_ENTRIES) this.prune(true);
    const id = randomUUID();
    this.entries.set(id, { email, createdAt: Date.now(), sends, attempts: 0 });
    return id;
  }

  private prune(force = false) {
    const cutoff = Date.now() - CODE_TTL_MS;
    for (const [id, e] of this.entries) if (e.createdAt < cutoff) this.entries.delete(id);
    if (force && this.entries.size >= MAX_ENTRIES) this.entries.clear();
  }

  /** A code can never be right. Mirrors the real order: expired, too many tries, wrong. */
  check(id: string): never {
    let e = this.entries.get(id);
    if (!e) {
      e = { email: "", createdAt: Date.now(), sends: [Date.now()], attempts: 0 };
      if (this.entries.size >= MAX_ENTRIES) this.prune(true);
      this.entries.set(id, e);
    }
    if (Date.now() - e.createdAt >= CODE_TTL_MS) throw new FakeChallengeError("CODE_EXPIRED");
    if (e.attempts >= CODE_MAX_ATTEMPTS) throw new FakeChallengeError("CODE_TOO_MANY_TRIES");
    e.attempts += 1;
    throw new FakeChallengeError(e.attempts >= CODE_MAX_ATTEMPTS ? "CODE_TOO_MANY_TRIES" : "CODE_INVALID");
  }

  /** Same cooldown and hourly limit as a real resend; returns the new challenge id. */
  resend(id: string): { id: string; sends: number; email: string } {
    const e = this.entries.get(id);
    const now = Date.now();
    const sends = (e?.sends ?? []).filter((t) => now - t < 3_600_000);
    if (e && sends.length && now - sends[sends.length - 1] < RESEND_COOLDOWN_MS) throw new FakeChallengeError("RATE_LIMITED");
    if (sends.length >= CODE_PER_HOUR) throw new FakeChallengeError("RATE_LIMITED");
    const next = [...sends, now];
    return { id: this.create(e?.email ?? "", next), sends: next.length, email: e?.email ?? "" };
  }
}
