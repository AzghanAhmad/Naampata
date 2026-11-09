"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bookmark, CalendarPlus, Flag, Mail, MessageCircle, MessageSquare, Phone, Share2, Smartphone } from "lucide-react";
import { Button, ConfirmDialog, Field, Select, Textarea, buttonClasses, toast } from "@/components/ui";
import { useMocks } from "@/config/env";
import { errorMessage } from "@/lib/api-client";
import { useAuthStore } from "@/stores/auth.store";
import { itemService, type ContactChannel, type PublicAuction } from "@/services/item.service";
import { ITEM_LABELS } from "@/types/item";
import { buildAuctionIcs, buildEventIcs } from "./lib/ics";

const REPORT_REASONS = ["Fake or misleading", "Spam", "Scam", "Inappropriate", "Stolen photo or text (copyright)"];
const REPORT_MAX = 500; // Rule 7.4 report free-text detail

const digits = (e164: string) => e164.replace(/[^\d]/g, "");

/** Shared by Offers, Events, Opportunities and Auctions: the same buttons, per OF 3.3, EV 3.3, BO 3.3 and AU 3.3. */
/**
 * AU 3.3 step 4: Save, Share, Add to calendar, contact, Report. Guests may share, add to calendar and tap
 * Call / Email / WhatsApp / SMS; Save, Report and Chat ask them to sign in (Rule 14.3).
 */
export function AuctionActions({ data, inert }: { data: PublicAuction; inert?: boolean }) {
  const { item, business } = data;
  const { status, user } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState("");
  const signedIn = status === "authenticated";

  const saved = useQuery({ queryKey: ["item-saved", item.id], queryFn: () => itemService.isSaved(item.id), enabled: signedIn && !inert });
  const save = useMutation({
    mutationFn: () => itemService.toggleSave(item.id),
    onSuccess: (r) => { qc.setQueryData(["item-saved", item.id], r.saved); toast.success(r.saved ? "Saved" : "Removed from saved"); },
    onError: (e) => toast.error("Couldn't save", errorMessage(e)),
  });
  const report = useMutation({
    mutationFn: () => itemService.report(item.id, reason, detail.trim()),
    onSuccess: () => { setReportOpen(false); setReason(""); setDetail(""); toast.success("Report sent", "Thanks. Our team will look at it."); },
    onError: (e) => toast.error("Couldn't send the report", errorMessage(e)),
  });

  const requireSignIn = () => {
    if (signedIn) return true;
    router.push(`/login?returnTo=${encodeURIComponent(pathname)}`);
    return false;
  };
  const tap = (channel: ContactChannel) => void itemService.recordContact(item.id, channel).catch(() => undefined);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: item.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied");
      }
      void itemService.recordShare(item.id).catch(() => undefined);
    } catch {
      /* share sheet dismissed */
    }
  }

  /** AU 4.3.1: a standard .ics file from our server; nothing is recorded when it is tapped. */
  function addToCalendar() {
    if (!useMocks) return window.location.assign(itemService.calendarFileUrl(item.id, item.kind));
    const blob = new Blob([item.kind === "EVENT" ? buildEventIcs(item, window.location.href) : buildAuctionIcs(item, window.location.href)], { type: "text/calendar;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${item.kind === "EVENT" ? "event" : "auction"}-${item.id}.ics`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const c = business.contact;
  const phone = c.primaryPhone?.e164;
  // EV 4.3.1: only on a Live event (or auction), hidden once cancelled; never offered for offers or opportunities.
  const showCalendar = item.state === "LIVE" && (item.kind === "EVENT" || item.kind === "AUCTION");
  return (
    <div className="space-y-3" inert={inert || undefined}>
      <div className="flex flex-wrap gap-2">
        {phone && <a href={`tel:${phone}`} onClick={() => tap("CALL")} className={buttonClasses("primary", "md")}><Phone className="h-4 w-4" />Call</a>}
        <Button variant="outline" onClick={() => {
          if (!requireSignIn()) return;
          if (!user?.emailVerified) return toast.warning("Verify your email to start a chat.");
          tap("CHAT");
          router.push(`/account/messages?listing=${business.id}`);
        }}><MessageSquare className="h-4 w-4" />Message</Button>
        {c.email && <a href={`mailto:${c.email.address}`} onClick={() => tap("EMAIL")} className={buttonClasses("outline", "md")}><Mail className="h-4 w-4" />Email</a>}
        {c.whatsapp && <a href={`https://wa.me/${digits(c.whatsapp)}`} target="_blank" rel="noopener noreferrer" onClick={() => tap("WHATSAPP")} className={buttonClasses("outline", "md")}><MessageCircle className="h-4 w-4" />WhatsApp</a>}
        {phone && <a href={`sms:${phone}`} onClick={() => tap("SMS")} className={buttonClasses("outline", "md")}><Smartphone className="h-4 w-4" />SMS</a>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => requireSignIn() && save.mutate()} loading={save.isPending} aria-pressed={!!saved.data}>
          <Bookmark className={saved.data ? "h-4 w-4 fill-current text-brand-500" : "h-4 w-4"} />{saved.data ? "Saved" : "Save"}
        </Button>
        <Button variant="outline" onClick={share}><Share2 className="h-4 w-4" />Share</Button>
        {showCalendar && <Button variant="outline" onClick={addToCalendar}><CalendarPlus className="h-4 w-4" />Add to calendar</Button>}
        <Button variant="ghost" onClick={() => requireSignIn() && setReportOpen(true)}><Flag className="h-4 w-4" />Report</Button>
      </div>
      <ConfirmDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onConfirm={() => report.mutate()}
        loading={report.isPending}
        confirmDisabled={!reason}
        title={`Report this ${ITEM_LABELS[item.kind].noun}`}
        confirmLabel="Send report"
        tone="danger"
      >
        <div className="space-y-4">
          <Field label="Reason" htmlFor="au-report-reason" required>
            <Select id="au-report-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Choose a reason</option>
              {REPORT_REASONS.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label="Details (optional)" htmlFor="au-report-detail" count={{ value: detail.length, max: REPORT_MAX }}>
            <Textarea id="au-report-detail" rows={3} maxLength={REPORT_MAX} value={detail} onChange={(e) => setDetail(e.target.value)} />
          </Field>
        </div>
      </ConfirmDialog>
    </div>
  );
}

export const PublicItemActions = AuctionActions;
