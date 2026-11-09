"use client";

import { useState } from "react";
import { Briefcase, CheckCircle2, FileClock } from "lucide-react";
import { Button, ButtonLink, CardSkeleton, ConfirmDialog } from "@/components/ui";
import { useDeleteDraft, useDraft } from "../hooks/use-business";

const points = ["One free listing per account, forever", "Live in 7 or 8 short steps", "Customers can call, WhatsApp, text, email and chat with you"];

/**
 * Shown to an account with no Live listing. A Draft counts as the account's one listing (BL 5.3.3): it never
 * expires (BL 5.3.1) and is deleted only by its owner (BL 5.3.2).
 */
export function ListYourBusiness() {
  const draft = useDraft();
  const remove = useDeleteDraft();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="container-page py-10">
      <div className="mx-auto max-w-2xl overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
        <div className="bg-navy-900 px-6 py-8 text-white sm:px-10">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-500">{draft.data ? <FileClock className="h-6 w-6" aria-hidden /> : <Briefcase className="h-6 w-6" aria-hidden />}</span>
          <h1 className="mt-4 text-2xl font-semibold">{draft.data ? "Finish your listing" : "List your business on NAAMPATA"}</h1>
          <p className="mt-2 text-slate-300">{draft.data ? `Your draft${draft.data.name ? ` for ${draft.data.name}` : ""} is saved. Nothing you typed is lost.` : "Your account doesn't have a listing yet. Add one and manage it from here."}</p>
        </div>
        <div className="space-y-5 px-6 py-6 sm:px-10">
          {draft.isPending ? <CardSkeleton lines={2} /> : draft.data ? (
            <div className="flex flex-wrap gap-2">
              <ButtonLink href="/account/business/new" size="lg">Continue your listing</ButtonLink>
              <Button variant="ghost" onClick={() => setConfirm(true)}>Delete draft</Button>
            </div>
          ) : (
            <>
              <ul className="space-y-2">
                {points.map((p) => (
                  <li key={p} className="flex items-center gap-2 text-body"><CheckCircle2 className="h-4 w-4 text-success" aria-hidden />{p}</li>
                ))}
              </ul>
              <ButtonLink href="/account/business/new" size="lg">List your business</ButtonLink>
            </>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        tone="danger"
        title="Delete your draft?"
        description="Everything typed in this draft is removed. You can start a new listing afterwards."
        confirmLabel="Delete draft"
        loading={remove.isPending}
        onConfirm={() => remove.mutate(undefined, { onSuccess: () => setConfirm(false) })}
      />
    </div>
  );
}
