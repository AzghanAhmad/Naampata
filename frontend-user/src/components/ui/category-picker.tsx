"use client";

import { useId, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/cn";
import type { CategoryRef } from "@/types/listing";

/** One top-level category with everything under it, in tree order. `depth` 1 = direct sub-category. */
export interface CategoryGroup {
  parent: CategoryRef;
  items: { cat: CategoryRef; depth: number; hasChildren: boolean }[];
}

/** Groups the flat tree list (parents come before their children) under each top-level category. Ids are untouched. */
export function groupCategories(all: CategoryRef[]): CategoryGroup[] {
  const groups: CategoryGroup[] = [];
  for (const c of all) {
    if (c.path.length === 1) groups.push({ parent: c, items: [] });
    else groups[groups.length - 1]?.items.push({ cat: c, depth: c.path.length - 1, hasChildren: false });
  }
  for (const g of groups) g.items.forEach((it, i) => { it.hasChildren = (g.items[i + 1]?.depth ?? 0) > it.depth; });
  return groups;
}

/**
 * Native `<select>` options: a group with sub-categories becomes an `<optgroup label=parent>`; with `parentAll`
 * its first option is "All of <parent>" (value = the parent id). A category with nothing under it is a plain option.
 */
export function CategorySelectOptions({ categories, parentAll = true }: { categories: CategoryRef[]; parentAll?: boolean }) {
  return (
    <>
      {groupCategories(categories).map((g) =>
        g.items.length === 0 ? (
          <option key={g.parent.id} value={g.parent.id}>{g.parent.name}</option>
        ) : (
          <optgroup key={g.parent.id} label={g.parent.name}>
            {parentAll && <option value={g.parent.id}>All of {g.parent.name}</option>}
            {g.items.map(({ cat, depth, hasChildren }) =>
              hasChildren && !parentAll ? null : (
                <option key={cat.id} value={cat.id}>{`${"  ".repeat(depth - 1)}${cat.name}`}</option>
              ),
            )}
          </optgroup>
        ),
      )}
    </>
  );
}

interface BaseProps {
  categories: CategoryRef[];
  label: string;
  /** Show the search box (it filters sub-categories and keeps the group headings). Default true. */
  searchable?: boolean;
  /** Ids that cannot be picked. */
  disabledIds?: string[];
  /** Lets a parent that has sub-categories be picked too (shown as "All of <parent>"). Default false. */
  selectableParents?: boolean;
  className?: string;
  maxHeightClass?: string;
}
type SingleProps = BaseProps & { mode: "single"; value: string; onChange: (id: string) => void };
type MultiProps = BaseProps & { mode: "multi"; value: string[]; onChange: (ids: string[]) => void; max?: number };

/**
 * The one grouped category list: each top-level category is a heading with its sub-categories under it
 * (radio buttons for one choice, checkboxes for several). A top-level category with no sub-categories is a normal option.
 */
export function CategoryPicker(props: SingleProps | MultiProps) {
  const { categories, label, searchable = true, disabledIds = [], selectableParents = false, className, maxHeightClass = "max-h-80" } = props;
  const uid = useId();
  const [q, setQ] = useState("");
  const groups = useMemo(() => groupCategories(categories), [categories]);
  const needle = q.trim().toLowerCase();
  const selected = props.mode === "multi" ? props.value : props.value ? [props.value] : [];
  const atMax = props.mode === "multi" && props.max !== undefined && props.value.length >= props.max;

  const toggle = (id: string) => {
    if (props.mode === "single") return props.onChange(id);
    props.onChange(props.value.includes(id) ? props.value.filter((x) => x !== id) : atMax ? props.value : [...props.value, id]);
  };

  const Option = ({ cat, text, indent }: { cat: CategoryRef; text: string; indent: number }) => {
    const on = selected.includes(cat.id);
    const off = disabledIds.includes(cat.id) || (props.mode === "multi" && !on && atMax);
    return (
      <label className={cn("flex min-h-10 cursor-pointer items-center gap-2.5 rounded-lg py-2 pr-3 text-sm hover:bg-canvas focus-within:ring-2 focus-within:ring-brand-500", on && "font-semibold text-brand-700", off && "cursor-not-allowed opacity-50")} style={{ paddingLeft: 12 + indent * 16 }}>
        <input
          type={props.mode === "multi" ? "checkbox" : "radio"}
          name={`${uid}-cat`}
          className="h-4 w-4 shrink-0 accent-brand-600"
          checked={on}
          disabled={off}
          onChange={() => toggle(cat.id)}
        />
        <span>{text}</span>
      </label>
    );
  };

  const blocks = groups.flatMap((g) => {
    const parentHit = g.parent.name.toLowerCase().includes(needle);
    if (g.items.length === 0) return !needle || parentHit ? [{ g, items: [] as CategoryGroup["items"] }] : [];
    const items = g.items.filter((it) => !needle || parentHit || it.cat.name.toLowerCase().includes(needle));
    return items.length ? [{ g, items }] : [];
  });

  return (
    <div className={cn("space-y-2", className)}>
      {searchable && (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" aria-label={`Search ${label}`} placeholder="Type to search" value={q} onChange={(e) => setQ(e.target.value)} className="w-full rounded-lg border border-line bg-surface py-2 pr-3 pl-9 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30" />
        </div>
      )}
      <div role="group" aria-label={label} className={cn("overflow-y-auto rounded-xl border border-line p-1", maxHeightClass)}>
        {blocks.length === 0 && <p className="p-3 text-caption">No category matches.</p>}
        {blocks.map(({ g, items }) => {
          if (g.items.length === 0) return <Option key={g.parent.id} cat={g.parent} text={g.parent.name} indent={0} />;
          const hid = `${uid}-${g.parent.id}`;
          return (
            <div key={g.parent.id} role="group" aria-labelledby={hid} className="py-1">
              <p id={hid} className="px-3 pt-2 pb-1 text-xs font-bold tracking-wide text-muted uppercase">{g.parent.name}</p>
              {selectableParents && <Option cat={g.parent} text={`All of ${g.parent.name}`} indent={0} />}
              {items.map(({ cat, depth, hasChildren }) =>
                hasChildren && !selectableParents ? (
                  <p key={cat.id} className="py-1 pr-3 text-xs font-semibold text-ink" style={{ paddingLeft: 12 + (depth - 1) * 16 }}>{cat.name}</p>
                ) : (
                  <Option key={cat.id} cat={cat} text={cat.name} indent={depth - 1} />
                ),
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
