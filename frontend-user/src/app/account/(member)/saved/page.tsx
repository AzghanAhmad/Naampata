"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookmarkX } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Badge, Button, ButtonLink, CardSkeleton, ConfirmDialog, EmptyState, ErrorState, toast } from "@/components/ui";
import { userService } from "@/services/user.service";
import { formatDate } from "@/lib/format";

export default function SavedPage() {
  const qc = useQueryClient();
  const saved = useQuery({ queryKey: ["saved"], queryFn: userService.saved });
  const [confirmClear, setConfirmClear] = useState(false);
  const clear = useMutation({
    mutationFn: userService.clearSaved,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["saved"] }); setConfirmClear(false); toast.success("Saved list cleared"); },
  });
  const remove = useMutation({
    mutationFn: userService.unsave,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["saved"] }); toast.success("Removed from saved"); },
  });

  return (
    <>
      <PageHeader
        title="Saved"
        description="Businesses and items you saved. Businesses only see how many people saved them, never who."
        actions={!!saved.data?.length && <Button variant="outline" onClick={() => setConfirmClear(true)}>Clear all</Button>}
      />
      {saved.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2">{[1, 2, 3, 4].map((i) => <CardSkeleton key={i} lines={1} />)}</div>
      ) : saved.isError ? (
        <ErrorState onRetry={() => saved.refetch()} />
      ) : !saved.data?.length ? (
        <div className="rounded-2xl border border-line bg-surface"><EmptyState title="Nothing saved yet" description="Tap Save on a business or offer to keep it here." action={<ButtonLink href="/search?q=">Start searching</ButtonLink>} /></div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {saved.data.map((s) => (
            <li key={s.id} className={`hover-pop flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 shadow-card ${s.unavailable ? "opacity-60" : ""}`}>
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-canvas">{s.imageUrl && <Image src={s.imageUrl} alt="" fill sizes="64px" className="object-cover" />}</div>
              <div className="min-w-0 flex-1">
                <Badge tone={s.kind === "LISTING" ? "navy" : "brand"}>{s.kind === "LISTING" ? "Business" : s.kind.charAt(0) + s.kind.slice(1).toLowerCase()}</Badge>
                {s.unavailable ? (
                  <p className="mt-1 truncate text-sm font-semibold">{s.title}</p>
                ) : (
                  <Link href={s.href} className="mt-1 block truncate text-sm font-semibold hover:text-brand-700">{s.title}</Link>
                )}
                <p className="truncate text-caption">{s.unavailable ? "No longer available" : s.subtitle} · saved {formatDate(s.savedAt)}</p>
              </div>
              <Button variant="ghost" size="icon" aria-label={`Remove ${s.title} from saved`} onClick={() => remove.mutate(s.id)} loading={remove.isPending && remove.variables === s.id}>
                {!(remove.isPending && remove.variables === s.id) && <BookmarkX className="h-4 w-4" />}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={() => clear.mutate()}
        loading={clear.isPending}
        tone="danger"
        title="Clear your saved list?"
        description="Everything you saved is removed from this list."
        confirmLabel="Clear all"
      />
    </>
  );
}
