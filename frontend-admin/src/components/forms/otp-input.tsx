"use client";

import { useRef } from "react";
import { cn } from "@/lib/cn";

/** Six boxes, auto-advance, backspace to previous, paste of a full code fills every box. */
export function OtpInput({
  value,
  onChange,
  onComplete,
  invalid,
  disabled,
  length = 6,
}: {
  value: string;
  onChange: (v: string) => void;
  onComplete?: (v: string) => void;
  invalid?: boolean;
  disabled?: boolean;
  length?: number;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length }, (_, i) => value[i] ?? "");

  function commit(next: string) {
    const clean = next.replace(/\D/g, "").slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
  }

  function setDigit(index: number, d: string) {
    const arr = [...digits];
    arr[index] = d;
    commit(arr.join(""));
    if (d && index < length - 1) refs.current[index + 1]?.focus();
  }

  return (
    <div className="flex justify-between gap-2" role="group" aria-label="Six-digit code">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid || undefined}
          onChange={(e) => setDigit(i, e.target.value.replace(/\D/g, "").slice(-1))}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !digits[i] && i > 0) {
              e.preventDefault();
              setDigit(i - 1, "");
              refs.current[i - 1]?.focus();
            }
            if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
            if (e.key === "ArrowRight" && i < length - 1) refs.current[i + 1]?.focus();
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text").replace(/\D/g, "");
            if (!text) return;
            e.preventDefault();
            commit(text);
            refs.current[Math.min(text.length, length) - 1]?.focus();
          }}
          onFocus={(e) => e.target.select()}
          className={cn(
            "h-12 w-full min-w-0 rounded-xl border bg-surface text-center text-lg font-semibold tabular-nums transition-colors focus:ring-4 focus:outline-none sm:h-14",
            invalid ? "border-danger focus:ring-red-100" : "border-line focus:border-brand-500 focus:ring-brand-100",
          )}
        />
      ))}
    </div>
  );
}
