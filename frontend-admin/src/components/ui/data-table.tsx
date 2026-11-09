"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3 } from "lucide-react";
import { cn } from "@/lib/cn";
import { TableSkeleton } from "./skeleton";
import { EmptyState, ErrorState } from "./states";
import { CursorPagination } from "./pagination";
import { Dropdown } from "./dropdown";

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  /** Value used for client-side sorting of the current page; server sort is passed via onSortChange. */
  sortValue?: (row: T) => string | number;
  className?: string;
  /** Hidden in the mobile card layout's secondary list. */
  primary?: boolean;
  hideable?: boolean;
}

export interface SortState {
  key: string;
  dir: "asc" | "desc";
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  empty?: { title: string; description?: string; action?: React.ReactNode };
  onRowClick?: (row: T) => void;
  rowActions?: (row: T) => React.ReactNode;
  toolbar?: React.ReactNode;
  pagination?: React.ComponentProps<typeof CursorPagination>;
  sort?: SortState;
  onSortChange?: (s: SortState) => void;
  caption?: string;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  error,
  onRetry,
  empty,
  onRowClick,
  rowActions,
  toolbar,
  pagination,
  sort: controlledSort,
  onSortChange,
  caption,
}: DataTableProps<T>) {
  const [localSort, setLocalSort] = useState<SortState | undefined>();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const sort = controlledSort ?? localSort;
  const visible = columns.filter((c) => !hidden.has(c.key));
  const hideable = columns.filter((c) => c.hideable);

  const sorted = useMemo(() => {
    if (!rows || !sort || onSortChange) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    return [...rows].sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      const r = av < bv ? -1 : av > bv ? 1 : 0;
      return sort.dir === "asc" ? r : -r;
    });
  }, [rows, sort, columns, onSortChange]);

  function toggleSort(key: string) {
    const next: SortState = sort?.key === key && sort.dir === "asc" ? { key, dir: "desc" } : { key, dir: "asc" };
    if (onSortChange) onSortChange(next);
    else setLocalSort(next);
  }

  const body = () => {
    if (loading) return <TableSkeleton cols={Math.min(visible.length, 6)} />;
    if (error) return <ErrorState onRetry={onRetry} />;
    if (!sorted || sorted.length === 0)
      return <EmptyState title={empty?.title ?? "Nothing here yet"} description={empty?.description} action={empty?.action} />;
    return (
      <>
        <table className="hidden w-full text-left text-sm md:table">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="bg-canvas/80 text-xs font-medium tracking-wide text-muted uppercase">
            <tr>
              {visible.map((c) => (
                <th key={c.key} scope="col" className={cn("px-4 py-3 font-medium", c.className)} aria-sort={sort?.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                  {c.sortValue || onSortChange ? (
                    <button type="button" onClick={() => toggleSort(c.key)} className="inline-flex items-center gap-1 uppercase hover:text-ink">
                      {c.header}
                      {sort?.key === c.key ? (
                        sort.dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                      ) : (
                        <ArrowUpDown className="h-3 w-3 opacity-40" />
                      )}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              ))}
              {rowActions && <th className="px-4 py-3"><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {sorted.map((row) => (
              <tr
                key={rowKey(row)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn("bg-surface transition-colors", onRowClick && "cursor-pointer hover:bg-navy-50/60")}
              >
                {visible.map((c) => (
                  <td key={c.key} className={cn("px-4 py-3 align-middle", c.className)}>{c.cell(row)}</td>
                ))}
                {rowActions && (
                  <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>{rowActions(row)}</td>
                )}
              </tr>
            ))}
          </tbody>
        </table>

        <ul className="divide-y divide-line md:hidden">
          {sorted.map((row) => {
            const primary = visible.filter((c) => c.primary);
            const rest = visible.filter((c) => !c.primary);
            return (
              <li key={rowKey(row)} className={cn("px-4 py-3.5", onRowClick && "cursor-pointer active:bg-navy-50")} onClick={onRowClick ? () => onRowClick(row) : undefined}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">{primary.map((c) => <div key={c.key}>{c.cell(row)}</div>)}</div>
                  {rowActions && <div onClick={(e) => e.stopPropagation()}>{rowActions(row)}</div>}
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5">
                  {rest.map((c) => (
                    <div key={c.key} className="min-w-0">
                      <dt className="text-caption">{c.header}</dt>
                      <dd className="truncate text-sm">{c.cell(row)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            );
          })}
        </ul>
      </>
    );
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
      {(toolbar || hideable.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">{toolbar}</div>
          {hideable.length > 0 && (
            <Dropdown
              label="Choose columns"
              trigger={
                <span className="inline-flex h-9 items-center gap-2 rounded-xl border border-line px-3 text-sm text-muted hover:bg-canvas">
                  <Columns3 className="h-4 w-4" /> Columns
                </span>
              }
              items={hideable.map((c) => ({
                label: `${hidden.has(c.key) ? "Show" : "Hide"} ${c.header}`,
                onSelect: () =>
                  setHidden((h) => {
                    const n = new Set(h);
                    if (n.has(c.key)) n.delete(c.key);
                    else n.add(c.key);
                    return n;
                  }),
              }))}
            />
          )}
        </div>
      )}
      {body()}
      {pagination && !loading && !error && (sorted?.length ?? 0) > 0 && (
        <div className="border-t border-line">
          <CursorPagination {...pagination} />
        </div>
      )}
    </div>
  );
}
