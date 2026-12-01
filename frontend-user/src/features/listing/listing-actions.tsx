"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Ban, Bookmark, Flag, Heart, MessageSquare, Share2 } from "lucide-react";
import { Button, ConfirmDialog, Field, Select, Textarea, toast } from "@/components/ui";
import { env } from "@/config/env";
import { useAuthStore } from "@/stores/auth.store";
import { listingService } from "@/services/listing.service";
import { errorMessage } from "@/lib/api-client";

/** BL 8.9 listing reasons on top of the five shared reasons (Rulebook 3.8.12). */
const REPORT_REASONS = [
  "Fake", "Spam", "Scam", "Inappropriate", "Stolen photo or text (copyright)",
  "Business does not exist", "Pretending to be another business", "Wrong location on the map", "Does not serve this area", "False claim", "Permanently closed", "Wrong category",
];
const FOLLOWED_ONCE_KEY = "naampata.followedOnce";

/** BL 3.20.5: actions that need the internet say so plainly and are never queued silently. */
function offline() {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    toast.warning("You're offline", "This needs an internet connection. Try again when you're back online.");
    return true;
  }
  return false;
}

/**
 * BL 4A: Share is open to guests; Save, Follow, Report and Chat need sign-in and return to this listing
 * (BL 4A.2, 3.21.3). Follow and Save are one tap each way, with no confirmation (BL 4A.3.3).
 */
export function ListingActions({ listingId, listingName, sharePath }: { listingId: string; listingName: string; sharePath: string }) {
  const { status, user } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const signedIn = status === "authenticated";
  const qc = useQueryClient();
  const viewer = useQuery({ queryKey: ["listing-viewer", listingId], queryFn: () => listingService.viewerState(listingId), enabled: signedIn });
  const [saved, setSaved] = useState(false);
  const [following, setFollowing] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [followedOnce, setFollowedOnce] = useState(true);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const own = user?.listingId === listingId || viewer.data?.ownsListing;

  useEffect(() => {
    if (!viewer.data) return;
    setSaved(viewer.data.saved);
    setFollowing(viewer.data.following);
    setBlocked(viewer.data.blocked);
  }, [viewer.data]);
  useEffect(() => {
    // TODO(spec): BL 4A.3.5 "until the user has followed once" should come from the account; kept per browser until the API exposes it.
    try {
      setFollowedOnce(localStorage.getItem(FOLLOWED_ONCE_KEY) === "1");
    } catch {
      setFollowedOnce(false);
    }
  }, []);

  const requireSignIn = () => {
    if (signedIn) return true;
    router.push(`/login?returnTo=${encodeURIComponent(pathname)}`);
    return false;
  };

  const save = useMutation({
    mutationFn: (next: boolean) => listingService.setSaved(listingId, next),
    // One tap each way: the button flips at once and goes back if the API refuses.
    onMutate: (next) => { setSaved(next); },
    onSuccess: (_, next) => { toast.success(next ? "Saved" : "Removed from saved", next ? "Find it any time under Saved." : undefined); qc.invalidateQueries({ queryKey: ["saved"] }); router.refresh(); },
    onError: (e, next) => { setSaved(!next); toast.error("Couldn't save", errorMessage(e)); },
  });
  const follow = useMutation({
    mutationFn: (next: boolean) => listingService.setFollowing(listingId, next),
    onMutate: (next) => { setFollowing(next); },
    onSuccess: (_, next) => {
      qc.invalidateQueries({ queryKey: ["following"] });
      router.refresh();
      if (next) {
        setFollowedOnce(true);
        try { localStorage.setItem(FOLLOWED_ONCE_KEY, "1"); } catch { /* storage unavailable */ }
      }
    },
    onError: (e, next) => { setFollowing(!next); toast.error("Couldn't update", errorMessage(e)); },
  });
  const report = useMutation({
    mutationFn: () => listingService.report(listingId, reason, note.trim() || undefined),
    // BL 4A.6.6: the reporter is told it was received, and nothing more.
    onSuccess: () => { toast.success("Report received"); setReportOpen(false); setReason(""); setNote(""); },
    onError: (e) => { toast.info(errorMessage(e)); setReportOpen(false); },
  });
  const block = useMutation({
    mutationFn: (next: boolean) => listingService.setBlocked(listingId, next),
    onSuccess: (_, next) => { setBlocked(next); setBlockOpen(false); toast.success(next ? "Blocked" : "Unblocked"); },
    onError: (e) => toast.error("Couldn't update", errorMessage(e)),
  });

  async function share() {
    // BL 4A.5.7: the shared link carries no tracking of the sharer — just the canonical address.
    const url = `${env.siteUrl || window.location.origin}${sharePath}`;
    try {
      if (navigator.share) await navigator.share({ title: listingName, url });
      else {
        await navigator.clipboard.writeText(url);
        toast.success("Link copied");
      }
      listingService.countShare(listingId).catch(() => undefined);
    } catch {
      /* share sheet dismissed */
    }
  }

  function chat() {
    if (!requireSignIn() || offline()) return;
    if (blocked && !viewer.data?.hasChat) return toast.info("You can't start a chat with this business right now.");
    router.push(`/account/messages?listing=${listingId}&name=${encodeURIComponent(listingName)}`);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {!own && <Button variant="primary" onClick={chat}><MessageSquare className="h-4 w-4" /> Chat</Button>}
        <Button variant="outline" onClick={() => requireSignIn() && !offline() && save.mutate(!saved)} loading={save.isPending} aria-pressed={saved}>
          <Bookmark className={saved ? "h-4 w-4 fill-current text-brand-500" : "h-4 w-4"} /> {saved ? "Saved" : "Save"}
        </Button>
        {!own && (
          <Button variant="outline" onClick={() => requireSignIn() && !offline() && follow.mutate(!following)} loading={follow.isPending} aria-pressed={following}>
            <Heart className={following ? "h-4 w-4 fill-current text-brand-500" : "h-4 w-4"} /> {following ? "Following" : "Follow"}
          </Button>
        )}
        <Button variant="outline" onClick={share}><Share2 className="h-4 w-4" /> Share</Button>
        {!own && (
          <>
            <Button variant="ghost" onClick={() => requireSignIn() && !offline() && setReportOpen(true)} aria-label="Report this listing"><Flag className="h-4 w-4" /></Button>
            {signedIn && <Button variant="ghost" onClick={() => (blocked ? block.mutate(false) : setBlockOpen(true))} aria-label={blocked ? "Unblock this business" : "Block this business"}><Ban className="h-4 w-4" />{blocked && <span className="text-sm">Unblock</span>}</Button>}
          </>
        )}
      </div>
      {/* BL 4A.3.5: told before they tap, every time until they have followed once. */}
      {!own && !following && !followedOnce && <p className="text-caption">{listingName} will be able to see that you follow them.</p>}

      <ConfirmDialog
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        onConfirm={() => report.mutate()}
        loading={report.isPending}
        confirmDisabled={!reason}
        title="Report this listing"
        confirmLabel="Send report"
        tone="danger"
      >
        <div className="space-y-4">
          <Field label="Reason" htmlFor="report-reason" required>
            <Select id="report-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="">Choose a reason</option>
              {REPORT_REASONS.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label="Details (optional)" htmlFor="report-note" count={{ value: note.length, max: 500 }}>
            <Textarea id="report-note" maxLength={500} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {/* TODO(spec): the optional details field and its 500 limit are not defined in BL; owned by the shared report flow (Rulebook 3.8). */}
        </div>
      </ConfirmDialog>
      <ConfirmDialog
        open={blockOpen}
        onClose={() => setBlockOpen(false)}
        onConfirm={() => block.mutate(true)}
        loading={block.isPending}
        title={`Block ${listingName}?`}
        description="Blocking stops contact. If this business broke a rule, report it too."
        confirmLabel="Block"
      />
    </div>
  );
}
