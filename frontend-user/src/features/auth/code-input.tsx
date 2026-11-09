"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { AL, AL_TEXT } from "@/constants/auth";
import { cn } from "@/lib/cn";

/**
 * AL 4.2: six boxes for a numeric code, auto-submits when full, paste and platform auto-fill
 * ("one-time-code"), and "Resend code" greyed for 60 seconds with a countdown.
 */
export function CodeInput({
  onComplete,
  onResend,
  error,
  errorKey,
  loading,
  className,
  extraActions,
}: {
  onComplete: (code: string) => void;
  onResend?: () => Promise<unknown> | void;
  error?: string;
  /** Changes on every failed attempt so the boxes clear even when the same message repeats. */
  errorKey?: number;
  loading?: boolean;
  className?: string;
  extraActions?: React.ReactNode;
}) {
  const n = AL.OTP_LENGTH;
  const [digits, setDigits] = useState<string[]>(Array(n).fill(""));
  const [wait, setWait] = useState<number>(AL.OTP_RESEND_SECONDS);
  const [resending, setResending] = useState(false);
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    refs.current[0]?.focus();
  }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  useEffect(() => {
    if (error) {
      setDigits(Array(n).fill(""));
      refs.current[0]?.focus();
    }
  }, [error, errorKey, n]);

  function commit(next: string[]) {
    setDigits(next);
    if (next.every((d) => d)) onComplete(next.join(""));
  }

  function onChange(i: number, value: string) {
    const clean = value.replace(/\D/g, "");
    if (clean.length > 1) {
      const next = [...digits];
      clean.slice(0, n - i).split("").forEach((d, k) => (next[i + k] = d));
      refs.current[Math.min(i + clean.length, n - 1)]?.focus();
      return commit(next);
    }
    const next = [...digits];
    next[i] = clean;
    if (clean && i < n - 1) refs.current[i + 1]?.focus();
    commit(next);
  }

  async function resend() {
    if (!onResend) return;
    setResending(true);
    try {
      await onResend();
      setDigits(Array(n).fill(""));
      setWait(AL.OTP_RESEND_SECONDS);
    } catch {
      // The caller shows the error (e.g. "Too many attempts. Try again later.").
    } finally {
      setResending(false);
    }
  }

  return (
    <div className={className}>
      <div className="flex justify-center gap-2 sm:gap-3" role="group" aria-label="6-digit code">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            aria-label={`Digit ${i + 1}`}
            maxLength={n}
            value={d}
            disabled={loading}
            onChange={(e) => onChange(i, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !digits[i] && i > 0) refs.current[i - 1]?.focus();
            }}
            className={cn(
              "h-14 w-11 rounded-xl border bg-surface text-center text-xl font-semibold text-ink focus:ring-4 focus:outline-none sm:w-12",
              error ? "border-danger focus:ring-red-100" : "border-line focus:border-brand-500 focus:ring-brand-100",
            )}
          />
        ))}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-center text-sm font-medium text-danger">
          {error}
        </p>
      )}
      {(onResend || extraActions) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {onResend && (
            <Button variant="ghost" size="sm" disabled={wait > 0} loading={resending} onClick={resend} aria-live="polite">
              {wait > 0 ? `${AL_TEXT.resend} (${wait}s)` : AL_TEXT.resend}
            </Button>
          )}
          {extraActions}
        </div>
      )}
    </div>
  );
}
