"use client";

import { SiteHeader } from "@/components/layout/site-header";
import { Skeleton } from "@/components/ui";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LegalChangeNotice } from "@/features/legal/legal-change-notice";
import { legalService } from "@/services/legal.service";
import { useLegalStore } from "@/stores/legal.store";
import { Notice, toast } from "@/components/ui";
import { SafetyAgreementGate } from "@/features/account/safety-agreement";

export default function AccountRootLayout({ children }: { children: React.ReactNode }) {
  const { status } = useRequireAuth();
  const qc = useQueryClient();
  const { readOnly, setReadOnly } = useLegalStore();
  const authed = status === "authenticated";
  useEffect(() => {
    if (authed && new URLSearchParams(window.location.search).get("legalNotice") === "1") {
      legalService.setDemoPending(true);
      void qc.invalidateQueries({ queryKey: ["legal-pending"] });
    }
  }, [authed, qc]);
  const pending = useQuery({ queryKey: ["legal-pending"], queryFn: legalService.pending, enabled: authed });
  const accept = useMutation({
    mutationFn: (v: string) => legalService.consent(v),
    onSuccess: () => { setReadOnly(false); void qc.invalidateQueries({ queryKey: ["legal-pending"] }); },
    onError: () => toast.error("Couldn't save that. Please try again."),
  });
  return (
    <>
      <SiteHeader />
      {pending.data && !readOnly && (
        <LegalChangeNotice change={pending.data} busy={accept.isPending} onAccept={() => accept.mutate(pending.data!.version)} onNotNow={() => setReadOnly(true)} />
      )}
      {pending.data && readOnly && (
        <div className="container-page pt-4"><Notice tone="warning" title="Read-only mode" action={<button className="text-sm font-medium underline" onClick={() => setReadOnly(false)}>Review and accept</button>}>You can look around, but you can&apos;t post, edit, message, review or buy until you accept the updated {pending.data.title}. Report, Block and Appeal still work.</Notice></div>
      )}
      {authed && <SafetyAgreementGate />}
      <main id="main" className="min-h-[70vh]">
        {status === "authenticated" ? (
          children
        ) : (
          <div className="container-page grid gap-6 py-8 lg:grid-cols-[240px_1fr]" aria-busy>
            <Skeleton className="hidden h-80 rounded-2xl lg:block" />
            <div className="space-y-4">
              <Skeleton className="h-8 w-60" />
              <Skeleton className="h-40 rounded-2xl" />
              <Skeleton className="h-40 rounded-2xl" />
            </div>
          </div>
        )}
      </main>
    </>
  );
}
