"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Field, Input, Modal } from "@/components/ui";
import { usePermission } from "@/hooks/use-permission";
import type { DigestAction, DigestContent } from "@/types/alert";
import { useDigestAction } from "../hooks/use-alerts";

function Section({ title, href, children, empty }: { title: string; href: string; children: React.ReactNode; empty: boolean }) {
  return (
    <section className="rounded-xl border border-line p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-label">{title}</h3>
        <Link href={href} className="text-xs font-medium text-navy-700 hover:text-brand-700">Open report</Link>
      </div>
      {empty ? <p className="text-caption">Nothing in this list today.</p> : <ul className="divide-y divide-line text-sm">{children}</ul>}
    </section>
  );
}

function sameAction(a: DigestAction | undefined, b: DigestAction): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** AP 4.10.1: the four digest lists, each line linking to its report, with the one action each allows. */
export function DigestPanel({ alertId, digest }: { alertId: string; digest: DigestContent }) {
  const canRemove = usePermission("MANAGE_PRODUCT_SUGGESTIONS");
  const canRename = usePermission("MANAGE_CATEGORIES");
  const canAdd = usePermission("MANAGE_PHOTO_EXCEPTIONS");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const action = useDigestAction(() => setRenaming(null));
  const run = (a: DigestAction) => action.mutate({ alertId, action: a });
  const busy = (a: DigestAction) => action.isPending && sameAction(action.variables?.action, a);

  return (
    <div className="mt-3 grid gap-3 lg:grid-cols-2">
      <Section title="New product suggestions" href="/reports/new-product-names" empty={digest.newSuggestions.length === 0}>
        {digest.newSuggestions.map((n) => {
          const a: DigestAction = { kind: "remove_suggestion", name: n.name };
          return (
            <li key={n.name} className="flex items-center justify-between gap-2 py-1.5">
              <Link href="/reports/new-product-names" className="hover:text-brand-700">
                {n.name} <span className="text-caption">· {n.listings} listings</span>
              </Link>
              {canRemove && (
                <Button size="sm" variant="ghost" className="text-danger" loading={busy(a)} onClick={() => run(a)}>
                  Remove
                </Button>
              )}
            </li>
          );
        })}
      </Section>
      <Section title="Categories the system made" href="/reports/other-category" empty={digest.systemCategories.length === 0}>
        {digest.systemCategories.map((c) => (
          <li key={c.name} className="flex items-center justify-between gap-2 py-1.5">
            <Link href="/reports/other-category" className="hover:text-brand-700">
              {c.name} <span className="text-caption">· under {c.parent}</span>
            </Link>
            {canRename && (
              <Button size="sm" variant="ghost" onClick={() => { setNewName(c.name); setRenaming(c.name); }}>
                Rename
              </Button>
            )}
          </li>
        ))}
      </Section>
      <Section title="20 most-used Unsorted product names" href="/reports/unsorted-products" empty={digest.unsorted.length === 0}>
        {digest.unsorted.map((u) => (
          <li key={u.name} className="flex items-center justify-between gap-2 py-1">
            <Link href="/reports/unsorted-products" className="hover:text-brand-700">{u.name}</Link>
            <span className="text-caption tabular-nums">{u.listings} listings</span>
          </li>
        ))}
      </Section>
      <Section title="Suggested photo exceptions (3 upheld appeals)" href="/lists/photo-exceptions" empty={digest.photoExceptions.length === 0}>
        {digest.photoExceptions.map((p) => {
          const a: DigestAction = { kind: "add_photo_exception", category: p.category, label: p.label };
          return (
            <li key={`${p.category}-${p.label}`} className="flex items-center justify-between gap-2 py-1.5">
              <Link href="/lists/photo-exceptions" className="hover:text-brand-700">{p.category} · {p.label}</Link>
              {canAdd && (
                <Button size="sm" variant="outline" loading={busy(a)} onClick={() => run(a)}>
                  Add
                </Button>
              )}
            </li>
          );
        })}
      </Section>
      {renaming && (
        <Modal
          open
          onClose={() => setRenaming(null)}
          title={`Rename ${renaming}`}
          description="Logged. Listings in this category keep it under the new name."
          footer={
            <>
              <Button variant="outline" onClick={() => setRenaming(null)}>Cancel</Button>
              <Button
                variant="navy"
                loading={action.isPending}
                disabled={!newName.trim() || newName.trim() === renaming}
                onClick={() => run({ kind: "rename_category", name: renaming, newName: newName.trim() })}
              >
                Rename
              </Button>
            </>
          }
        >
          <Field label="New name" htmlFor="digest-rename">
            <Input id="digest-rename" value={newName} maxLength={60} onChange={(e) => setNewName(e.target.value)} />
          </Field>
        </Modal>
      )}
    </div>
  );
}
