"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { QueryBoundary } from "@/components/admin/query-boundary";
import { ReasonDialog } from "@/components/admin/reason-dialog";
import { Badge, Button, toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import { formatDateTime } from "@/lib/format";
import { CSAM_CLEAR_REASONS, CSAM_CONFIRM_REASONS, csamService, type CsamCase } from "@/services/csam.service";

const SOURCE_LABEL = { SCAN: "Automatic scan", REPORT: "User report" } as const;
const STATUS_TONE = { OPEN: "warning", CONFIRMED: "danger", CLEARED: "neutral" } as const;

/** The image stays blurred and is fetched only on click: the server writes an audit row for every reveal. */
function RevealImage({ id }: { id: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const reveal = useMutation({
    mutationFn: () => csamService.reveal(id),
    onSuccess: (r) => {
      setUrl(r.url);
      setShown(true);
    },
    onError: (e) => toast.error("Could not open the image", errorMessage(e)),
  });
  if (!shown)
    return (
      <div className="flex h-40 w-full items-center justify-center rounded-xl bg-navy-900 text-center">
        <Button variant="outline" loading={reveal.isPending} onClick={() => reveal.mutate()}>Click to reveal (logged)</Button>
      </div>
    );
  if (!url) return <p className="rounded-xl bg-navy-900 p-4 text-sm text-navy-100/80">No image is attached to this case.</p>;
  return (
    <div className="relative">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" draggable={false} className="h-40 w-full rounded-xl object-cover blur-xl transition hover:blur-none focus:blur-none" tabIndex={0} />
      <button type="button" className="absolute right-2 top-2 rounded bg-white/90 px-2 py-1 text-xs" onClick={() => setShown(false)}>Hide</button>
    </div>
  );
}

/** AP 4.16: list of cases, Confirm or Not CSAM with a reason and an escalation note. Nothing here is copyable. */
export function CsamCases() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ["queues", "csam", "cases"], queryFn: () => csamService.cases(), gcTime: 0, staleTime: 0 });
  const [deciding, setDeciding] = useState<{ item: CsamCase; decision: "CONFIRM" | "CLEAR" } | null>(null);
  const decide = useMutation({
    mutationFn: (v: { id: string; decision: "CONFIRM" | "CLEAR"; reason: string; note?: string }) => csamService.decide(v.id, v.decision, v.reason, v.note),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["queues"] });
      toast.success("Decision saved", "Written to the audit log.");
      setDeciding(null);
    },
    onError: (e) => toast.error("Decision not saved", errorMessage(e)),
  });
  return (
    <>
      <QueryBoundary query={query} isEmpty={(d) => d.length === 0} empty={{ title: "No cases", description: "A user report about child safety, or a scanner flag, opens a case here.", icon: <ShieldAlert className="h-6 w-6" /> }}>
        {(cases) => (
          <div className="space-y-4">
            {cases.map((c) => (
              <article key={c.id} className="rounded-2xl border-2 border-navy-900 bg-navy-950 p-5 text-white shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide">
                    <ShieldAlert className="h-4 w-4 text-brand-500" aria-hidden /> Case {c.id.slice(0, 8)}
                  </p>
                  <Badge tone={STATUS_TONE[c.status]}>{c.status === "OPEN" ? "Open" : c.status === "CONFIRMED" ? "Confirmed" : "Not CSAM"}</Badge>
                </div>
                <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
                  <div><dt className="text-xs text-navy-100/60">Source</dt><dd className="font-medium">{SOURCE_LABEL[c.source]}</dd></div>
                  <div><dt className="text-xs text-navy-100/60">Detected</dt><dd className="font-medium">{formatDateTime(c.detectedAt)}</dd></div>
                  <div><dt className="text-xs text-navy-100/60">Business</dt><dd className="font-mono font-medium">{c.businessId ?? "—"}</dd></div>
                </dl>
                {c.hasImage && <div className="mt-4"><RevealImage id={c.id} /></div>}
                {c.status !== "OPEN" && (
                  <p className="mt-3 text-sm text-navy-100/80">
                    {c.note}{c.escalationNote ? ` · Escalation note: ${c.escalationNote}` : ""}{c.decidedAt ? ` · ${formatDateTime(c.decidedAt)}` : ""}
                  </p>
                )}
                {c.status === "OPEN" && (
                  <div className="mt-4 flex flex-wrap gap-2 rounded-xl bg-white p-3">
                    <Button variant="danger" onClick={() => setDeciding({ item: c, decision: "CONFIRM" })}>Confirm</Button>
                    <Button variant="navy" onClick={() => setDeciding({ item: c, decision: "CLEAR" })}>Not CSAM</Button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </QueryBoundary>
      {deciding && (
        <ReasonDialog
          open
          onClose={() => setDeciding(null)}
          title={deciding.decision === "CONFIRM" ? `Confirm case ${deciding.item.id.slice(0, 8)}` : `Not CSAM: case ${deciding.item.id.slice(0, 8)}`}
          description={deciding.decision === "CONFIRM" ? "The post is removed at once. The escalation note goes to whoever files the legal report." : "The case is closed as a false match."}
          reasons={deciding.decision === "CONFIRM" ? CSAM_CONFIRM_REASONS : CSAM_CLEAR_REASONS}
          confirmLabel={deciding.decision === "CONFIRM" ? "Confirm" : "Not CSAM"}
          tone={deciding.decision === "CONFIRM" ? "danger" : "default"}
          noteRequired={deciding.decision === "CONFIRM"}
          noteLabel="Escalation note"
          pending={decide.isPending}
          onConfirm={(v) => decide.mutate({ id: deciding.item.id, decision: deciding.decision, reason: v.reason, note: v.note || undefined })}
        />
      )}
    </>
  );
}
