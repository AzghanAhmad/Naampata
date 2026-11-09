"use client";

import Link from "next/link";
import { useRef } from "react";
import { cn } from "@/lib/cn";

export interface TabItem<T extends string = string> {
  value: T;
  label: React.ReactNode;
  count?: number;
  href?: string;
  disabled?: boolean;
}

export function Tabs<T extends string>({
  items,
  value,
  onChange,
  className,
  variant = "underline",
}: {
  items: TabItem<T>[];
  value: T;
  onChange?: (v: T) => void;
  className?: string;
  variant?: "underline" | "pill";
}) {
  const listRef = useRef<HTMLDivElement>(null);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const enabled = items.filter((i) => !i.disabled);
    const idx = enabled.findIndex((i) => i.value === value);
    const next = enabled[(idx + (e.key === "ArrowRight" ? 1 : -1) + enabled.length) % enabled.length];
    onChange?.(next.value);
    listRef.current?.querySelector<HTMLElement>(`[data-value="${next.value}"]`)?.focus();
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      onKeyDown={onKeyDown}
      className={cn(
        "flex gap-1 overflow-x-auto [scrollbar-width:none]",
        variant === "underline" ? "border-b border-line" : "rounded-xl bg-navy-50 p-1",
        className,
      )}
    >
      {items.map((item) => {
        const active = item.value === value;
        const cls = cn(
          "inline-flex shrink-0 items-center gap-2 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-40",
          variant === "underline"
            ? cn("-mb-px border-b-2 px-3 py-2.5", active ? "border-brand-500 text-ink" : "border-transparent text-muted hover:text-ink")
            : cn("rounded-lg px-3 py-1.5", active ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink"),
        );
        const content = (
          <>
            {item.label}
            {item.count !== undefined && (
              <span className={cn("rounded-full px-1.5 text-xs tabular-nums", active ? "bg-brand-50 text-brand-700" : "bg-slate-100 text-muted")}>
                {item.count}
              </span>
            )}
          </>
        );
        return item.href ? (
          <Link key={item.value} href={item.href} role="tab" aria-selected={active} data-value={item.value} className={cls}>
            {content}
          </Link>
        ) : (
          <button
            key={item.value}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            data-value={item.value}
            disabled={item.disabled}
            onClick={() => onChange?.(item.value)}
            className={cls}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
