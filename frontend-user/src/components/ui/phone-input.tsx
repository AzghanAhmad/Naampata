"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { COUNTRIES, DEFAULT_COUNTRY, countryByIso, flagOf, splitPhone, toE164 } from "@/lib/phone";

/**
 * Country-code picker (searchable) + national number. `value` and `onChange` use E.164 ("+923331234567");
 * an empty number reports "".
 */
export function PhoneInput({ id, value, onChange, defaultCountry = DEFAULT_COUNTRY, invalid, disabled, placeholder, className }: {
  id?: string; value: string; onChange: (e164: string) => void; defaultCountry?: string; invalid?: boolean; disabled?: boolean; placeholder?: string; className?: string;
}) {
  const initial = splitPhone(value, defaultCountry);
  const [iso, setIso] = useState(initial.iso);
  const [national, setNational] = useState(initial.national);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const country = countryByIso(iso);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/^\+/, "");
    return s ? COUNTRIES.filter((c) => c.name.toLowerCase().includes(s) || c.dial.startsWith(s) || c.iso.toLowerCase() === s) : COUNTRIES;
  }, [q]);

  const emit = (nextIso: string, nextNational: string) => onChange(toE164(nextIso, nextNational));

  return (
    <div ref={box} className={cn("relative flex gap-2", className)}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Country code, ${country.name} +${country.dial}`}
        onClick={() => setOpen((o) => !o)}
        className={cn("inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border bg-surface px-2.5 text-sm", invalid ? "border-danger" : "border-line hover:border-slate-300")}
      >
        <span aria-hidden>{flagOf(country.iso)}</span>
        <span>+{country.dial}</span>
        <ChevronDown className="h-3.5 w-3.5 text-muted" aria-hidden />
      </button>
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        maxLength={18}
        disabled={disabled}
        placeholder={placeholder ?? "Phone number"}
        aria-invalid={invalid || undefined}
        value={national}
        onChange={(e) => { const v = e.target.value.replace(/[^\d\s()-]/g, ""); setNational(v); emit(iso, v); }}
        className={cn("h-10 w-full rounded-xl border bg-surface px-3.5 text-sm text-ink focus:outline-none focus:ring-4", invalid ? "border-danger focus:ring-red-100" : "border-line focus:border-brand-500 focus:ring-brand-100")}
      />
      {open && (
        <div className="absolute left-0 top-11 z-50 w-72 max-w-[85vw] rounded-xl border border-line bg-surface p-2 shadow-lg">
          <input autoFocus aria-label="Search countries" placeholder="Search country or code" value={q} onChange={(e) => setQ(e.target.value)} className="mb-2 h-9 w-full rounded-lg border border-line px-3 text-sm focus:outline-none" />
          <ul role="listbox" className="max-h-56 overflow-y-auto">
            {list.map((c) => (
              <li key={c.iso} role="option" aria-selected={c.iso === iso}>
                <button type="button" className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-canvas", c.iso === iso && "bg-canvas font-medium")} onClick={() => { setIso(c.iso); setOpen(false); setQ(""); emit(c.iso, national); }}>
                  <span aria-hidden>{flagOf(c.iso)}</span><span className="flex-1 truncate">{c.name}</span><span className="text-muted">+{c.dial}</span>
                </button>
              </li>
            ))}
            {list.length === 0 && <li className="px-2 py-2 text-sm text-muted">No match</li>}
          </ul>
        </div>
      )}
    </div>
  );
}
