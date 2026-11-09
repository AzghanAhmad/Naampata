"use client";

import { useState } from "react";
import { Lock, Smartphone, X } from "lucide-react";
import { Button, ButtonLink, CardSkeleton, ErrorState, Input } from "@/components/ui";
import { cn } from "@/lib/cn";

/** Paid-only fields: shown greyed with an upgrade prompt, never hidden (Rulebook 2.4.2, BL 6.6). */
export function LockedField({ locked, children, message = "Part of the Paid plan." }: { locked: boolean; children: React.ReactNode; message?: string }) {
  if (!locked) return <>{children}</>;
  return (
    <div className="relative rounded-xl border border-dashed border-line bg-canvas p-3">
      <div className="pointer-events-none opacity-50" aria-disabled>{children}</div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
        <Lock className="h-4 w-4 text-brand-600" aria-hidden />
        <span>{message}</span>
        <ButtonLink href="/account/business/plan" variant="ghost" size="sm" className="text-brand-700">See plans</ButtonLink>
      </div>
    </div>
  );
}

/** The only purchase affordance on the web (Rulebook 2.2.2): an explanation, never a payment. */
export function BuyInApp({ className, note }: { className?: string; note?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      <Button variant="navy" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Smartphone className="h-4 w-4" aria-hidden /> Buy in the NAAMPATA app
      </Button>
      {open && (
        <p className="mt-2 text-meta">
          {note ?? "Payments happen only in the NAAMPATA app on Android or iPhone. Open the app, sign in with this account, and buy there."}
          {/* TODO(spec): app store links / deep link are not specified for the web app. */}
        </p>
      )}
    </div>
  );
}

export function QueryBoundary<T>({
  query,
  children,
  skeleton = <CardSkeleton lines={4} />,
}: {
  query: { data: T | undefined; isPending: boolean; isError: boolean; refetch: () => unknown };
  children: (data: T) => React.ReactNode;
  skeleton?: React.ReactNode;
}) {
  if (query.isPending) return <>{skeleton}</>;
  if (query.isError || query.data === undefined) return <ErrorState onRetry={() => query.refetch()} />;
  return <>{children(query.data)}</>;
}

export function CheckboxGroup({ options, value, onChange, name, className }: { options: string[]; value: string[]; onChange: (v: string[]) => void; name: string; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)} role="group" aria-label={name}>
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            key={o}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={cn("rounded-full border px-3 py-1.5 text-sm transition-colors", on ? "border-navy-900 bg-navy-900 text-white" : "border-line bg-surface text-ink hover:border-slate-300")}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

/** Tag input: Enter adds; validates each tag; shows remaining slots. */
export function TagInput({
  value,
  onChange,
  max,
  validate,
  placeholder,
  id,
  maxLength,
}: {
  value: string[];
  onChange: (v: string[]) => void;
  max: number;
  validate: (tag: string, all: string[]) => string | null;
  placeholder?: string;
  id?: string;
  maxLength?: number;
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const full = value.length >= max;
  function add() {
    const t = draft.trim().replace(/\s+/g, " ");
    if (!t) return;
    const err = validate(t, value);
    if (err) return setError(err);
    onChange([...value, t]);
    setDraft("");
    setError(null);
  }
  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <Input
          id={id}
          value={draft}
          maxLength={maxLength}
          disabled={full}
          placeholder={full ? `Limit of ${max} reached` : placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          invalid={!!error}
        />
        <Button variant="outline" onClick={add} disabled={full || !draft.trim()}>Add</Button>
      </div>
      {error && <p role="alert" className="text-xs font-medium text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-navy-50 py-1 pr-1.5 pl-3 text-sm text-navy-900">
            {t}
            <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="rounded-full p-0.5 hover:bg-navy-100">
              <X className="h-3.5 w-3.5" />
            </button>
          </span>
        ))}
      </div>
      <p className="text-caption">{value.length}/{max} used</p>
    </div>
  );
}

export function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="hover-pop rounded-xl border border-line bg-surface p-4">
      <p className="text-meta">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-ink tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-caption">{hint}</p>}
    </div>
  );
}
