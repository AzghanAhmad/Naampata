"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SectionTab {
  id: string;
  label: string;
}

/** How far below the top of the viewport a section's start counts as "the one being read" (sticky bars + a little air). */
const SPY_OFFSET = 150;

/**
 * Sticky bar of section links for a long page. The tab of the section being read is highlighted (scroll-spy), it scrolls
 * itself into view in the bar, and the bar can be scrolled with its scrollbar, the arrow buttons, the mouse (drag),
 * touch, or the keyboard (Left/Right/Home/End move between tabs).
 */
export function SectionTabs({ tabs, label = "Sections" }: { tabs: readonly SectionTab[]; label?: string }) {
  const [active, setActive] = useState(tabs[0]?.id ?? "");
  const [edges, setEdges] = useState({ left: false, right: false });
  const bar = useRef<HTMLDivElement>(null);
  const links = useRef(new Map<string, HTMLAnchorElement>());
  /** Until this time the spy ignores scroll events: a tab was just clicked and the page is scrolling to its section. */
  const holdUntil = useRef(0);
  const drag = useRef<{ x: number; left: number; moved: boolean } | null>(null);

  const updateEdges = useCallback(() => {
    const el = bar.current;
    if (!el) return;
    setEdges({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
  }, []);

  /** Scrolls the bar itself (never the page) so the tab is in view, centred when there is room. */
  const reveal = useCallback((id: string, smooth = true) => {
    const el = bar.current;
    const link = links.current.get(id);
    if (!el || !link) return;
    el.scrollTo({ left: link.offsetLeft - (el.clientWidth - link.offsetWidth) / 2, behavior: smooth ? "smooth" : "auto" });
  }, []);

  const spy = useCallback(() => {
    if (Date.now() < holdUntil.current) return;
    let current = tabs[0]?.id ?? "";
    for (const t of tabs) {
      const node = document.getElementById(t.id);
      if (node && node.getBoundingClientRect().top <= SPY_OFFSET) current = t.id;
    }
    // At the very bottom the last section may be too short to reach the offset: it is still the one in view.
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) current = tabs[tabs.length - 1]?.id ?? current;
    setActive(current);
  }, [tabs]);

  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(spy);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    // A section opened by a link (#hash) is the active one from the start.
    const hash = window.location.hash.slice(1);
    if (hash && tabs.some((t) => t.id === hash)) setActive(hash);
    else spy();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [spy, tabs]);

  useEffect(() => reveal(active), [active, reveal]);

  useEffect(() => {
    updateEdges();
    window.addEventListener("resize", updateEdges);
    return () => window.removeEventListener("resize", updateEdges);
  }, [updateEdges]);

  function open(e: React.MouseEvent, id: string) {
    e.preventDefault();
    if (drag.current?.moved) return;
    const node = document.getElementById(id);
    if (!node) return;
    setActive(id);
    holdUntil.current = Date.now() + 800;
    node.scrollIntoView({ behavior: "smooth", block: "start" });
    try { window.history.replaceState(null, "", `#${id}`); } catch { /* history unavailable */ }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const ids = tabs.map((t) => t.id);
    const at = ids.indexOf(document.activeElement?.getAttribute("data-tab") ?? "");
    if (at < 0) return;
    const next = e.key === "ArrowRight" ? Math.min(at + 1, ids.length - 1) : e.key === "ArrowLeft" ? Math.max(at - 1, 0) : e.key === "Home" ? 0 : e.key === "End" ? ids.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    links.current.get(ids[next])?.focus();
  }

  function scrollBy(dir: -1 | 1) {
    const el = bar.current;
    if (el) el.scrollBy({ left: dir * Math.max(160, el.clientWidth * 0.7), behavior: "smooth" });
  }

  /* Mouse drag (touch already scrolls natively). A drag of more than a few pixels does not count as a click. */
  function onPointerDown(e: React.PointerEvent) {
    if (e.pointerType !== "mouse" || e.button !== 0 || !bar.current) return;
    drag.current = { x: e.clientX, left: bar.current.scrollLeft, moved: false };
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || !bar.current) return;
    const dx = e.clientX - d.x;
    if (!d.moved && Math.abs(dx) > 5) d.moved = true;
    if (d.moved) bar.current.scrollLeft = d.left - dx;
  }
  function endDrag() {
    const d = drag.current;
    if (!d) return;
    // Keep `moved` just long enough for the click that follows the release to be ignored.
    setTimeout(() => { if (drag.current === d) drag.current = null; }, 0);
  }

  const arrow = "absolute top-1/2 z-10 hidden h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full border border-line bg-surface text-muted shadow-card hover:text-ink sm:flex";
  return (
    <div className="sticky top-16 z-10 mb-5">
      <div className="relative rounded-xl border border-line bg-surface/95 backdrop-blur">
        {edges.left && <button type="button" aria-label="Scroll sections left" onClick={() => scrollBy(-1)} className={cn(arrow, "left-1")}><ChevronLeft className="h-4 w-4" /></button>}
        {edges.right && <button type="button" aria-label="Scroll sections right" onClick={() => scrollBy(1)} className={cn(arrow, "right-1")}><ChevronRight className="h-4 w-4" /></button>}
        <nav
          ref={bar}
          aria-label={label}
          onScroll={updateEdges}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerLeave={endDrag}
          className="flex cursor-grab touch-pan-x gap-1 overflow-x-auto p-1 pb-2 select-none active:cursor-grabbing [scrollbar-color:var(--color-slate-300)_transparent] [scrollbar-width:thin]"
        >
          {tabs.map((t) => {
            const on = t.id === active;
            return (
              <a
                key={t.id}
                href={`#${t.id}`}
                data-tab={t.id}
                ref={(node) => { if (node) links.current.set(t.id, node); else links.current.delete(t.id); }}
                aria-current={on ? "true" : undefined}
                draggable={false}
                onClick={(e) => open(e, t.id)}
                className={cn(
                  "shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                  on ? "bg-navy-900 text-white" : "text-muted hover:bg-navy-50 hover:text-ink",
                )}
              >
                {t.label}
              </a>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
