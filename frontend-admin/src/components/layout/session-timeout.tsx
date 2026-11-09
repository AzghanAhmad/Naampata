"use client";

import { useEffect, useRef, useState } from "react";
import { Clock } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { useSessionStore } from "@/stores/session.store";
import { useSignOut } from "@/features/auth/hooks/use-sign-out";

/** AP 6.3 / AP 8.2: ADMIN_IDLE_MINUTES = 30 and ADMIN_SESSION_HOURS = 12. The API enforces both again. */
const IDLE_MS = 30 * 60_000;
const MAX_MS = 12 * 3_600_000;
const WARN_BEFORE_MS = 2 * 60_000;
const ACTIVITY_KEY = "naampata-admin-last-activity";
const EVENTS = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

function readShared(): number {
  try {
    return Number(localStorage.getItem(ACTIVITY_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeShared(t: number) {
  try {
    localStorage.setItem(ACTIVITY_KEY, String(t));
  } catch {
    /* storage blocked: this tab keeps its own clock */
  }
}

function minutesSeconds(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Warns two minutes before an idle or 12-hour sign-out, then signs out. Activity in any open tab of the
 * panel counts. Signing in again needs the 2FA code (AP 6.3).
 */
export function SessionTimeout() {
  const signedInAt = useSessionStore((s) => s.session?.signedInAt);
  const signOut = useSignOut();
  const last = useRef(Date.now());
  const [clock, setClock] = useState(() => ({ now: Date.now(), last: Date.now() }));
  const ended = useRef(false);

  useEffect(() => {
    last.current = Math.max(Date.now(), readShared());
    writeShared(last.current);
    let throttle = 0;
    const onActivity = () => {
      const t = Date.now();
      if (t - throttle < 5_000) return;
      throttle = t;
      last.current = t;
      writeShared(t);
    };
    EVENTS.forEach((e) => window.addEventListener(e, onActivity, { passive: true }));
    const tick = window.setInterval(() => {
      last.current = Math.max(last.current, readShared());
      setClock({ now: Date.now(), last: last.current });
    }, 1_000);
    return () => {
      EVENTS.forEach((e) => window.removeEventListener(e, onActivity));
      window.clearInterval(tick);
    };
  }, []);

  const idleLeft = IDLE_MS - (clock.now - clock.last);
  const maxLeft = signedInAt ? MAX_MS - (clock.now - new Date(signedInAt).getTime()) : Infinity;
  const left = Math.min(idleLeft, maxLeft);
  const byMax = maxLeft <= idleLeft;

  useEffect(() => {
    if (left <= 0 && !ended.current) {
      ended.current = true;
      void signOut(byMax ? "max" : "idle");
    }
  }, [left, byMax, signOut]);

  const stay = () => {
    const t = Date.now();
    last.current = t;
    writeShared(t);
    setClock({ now: t, last: t });
  };

  return (
    <Modal
      open={left > 0 && left <= WARN_BEFORE_MS}
      onClose={byMax ? () => undefined : stay}
      title={byMax ? "Your session reaches its 12-hour limit" : "You will be signed out soon"}
      description={
        byMax
          ? "Admin sessions last at most 12 hours. Anything not yet confirmed will be lost; sign in again with your 2FA code to continue."
          : "Admin sessions end after 30 minutes without activity. Anything not yet confirmed will be lost."
      }
      footer={
        <>
          <Button variant="outline" onClick={() => void signOut("manual")}>Sign out now</Button>
          {!byMax && <Button variant="navy" onClick={stay}>Stay signed in</Button>}
        </>
      }
    >
      <p className="flex items-center gap-2 text-sm">
        <Clock className="h-4 w-4 text-muted" aria-hidden />
        Signing out in <strong className="tabular-nums">{minutesSeconds(left)}</strong>
      </p>
    </Modal>
  );
}
