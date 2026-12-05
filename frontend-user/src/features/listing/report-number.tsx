"use client";

import { useState } from "react";
import { Flag, Phone } from "lucide-react";
import { Button, Field, Modal, Select, Textarea, toast } from "@/components/ui";
import { errorMessage } from "@/lib/api-client";
import { formatPhone } from "@/lib/format";
import { businessService, type NumberReportReason } from "@/services/business.service";
import type { PublicListing } from "@/types/listing";

const REASONS: { value: NumberReportReason; label: string }[] = [
  { value: "WRONG_NUMBER", label: "Wrong number" },
  { value: "NOT_THIS_BUSINESS", label: "Not this business" },
  { value: "SPAM_OR_SCAM", label: "Spam or scam" },
  { value: "OTHER", label: "Other" },
];

function ReportNumberButton({ listingId, numberKey, label }: { listingId: string; numberKey: string; label: string }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<NumberReportReason>("WRONG_NUMBER");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    try {
      await businessService.reportNumber(listingId, { numberKey, reason, note: note.trim() || undefined });
      toast.success("Thank you. We got your report.");
      setOpen(false);
      setNote("");
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button type="button" title="Report this number" aria-label={`Report this number: ${label}`} onClick={() => setOpen(true)} className="inline-flex h-6 w-6 items-center justify-center rounded text-muted hover:bg-canvas hover:text-danger">
        <Flag className="h-3.5 w-3.5" aria-hidden />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Report this number" size="sm" footer={<Button loading={busy} onClick={submit}>Send report</Button>}>
        <div className="space-y-3">
          <p className="text-meta">{label}</p>
          <Field label="Reason" htmlFor="nr-reason">
            <Select id="nr-reason" value={reason} onChange={(e) => setReason(e.target.value as NumberReportReason)}>
              {REASONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </Select>
          </Field>
          <Field label="Note (optional)" htmlFor="nr-note" count={{ value: note.length, max: 300 }}>
            <Textarea id="nr-note" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </>
  );
}

/** Each shown number with a small report flag. Numbers hidden after reports never reach this list. */
export function ListingNumbers({ listing }: { listing: PublicListing }) {
  const c = listing.contact;
  const rows: { key: string; label: string; e164: string }[] = [];
  if (c.primaryPhone?.e164) rows.push({ key: "PHONE", label: "Phone", e164: c.primaryPhone.e164 });
  if (c.whatsapp && c.whatsapp !== c.primaryPhone?.e164) rows.push({ key: "WHATSAPP", label: "WhatsApp", e164: c.whatsapp });
  (c.extraPhones ?? []).forEach((p, i) => rows.push({ key: `EXTRA:${i}`, label: p.label, e164: p.e164 }));
  if (rows.length === 0) return null;
  return (
    <ul className="mt-3 space-y-1 text-sm">
      {rows.map((r) => (
        <li key={r.key} className="flex items-center gap-2">
          <Phone className="h-3.5 w-3.5 text-muted" aria-hidden />
          <span dir="auto" className="text-caption">{r.label}</span>
          <span>{formatPhone(r.e164)}</span>
          <ReportNumberButton listingId={listing.id} numberKey={r.key} label={`${r.label}: ${formatPhone(r.e164)}`} />
        </li>
      ))}
    </ul>
  );
}
