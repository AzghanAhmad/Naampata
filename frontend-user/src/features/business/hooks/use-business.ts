"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { OFFLINE_MESSAGE, businessService, type LeadTab, type ListingConsent, type ListingDraft, type OwnerItemInput, type OwnerListing } from "@/services/business.service";
import { ApiError, errorMessage } from "@/lib/api-client";
import { planService } from "@/services/plan.service";
import { chatService } from "@/services/chat.service";
import { categoryService } from "@/services/category.service";
import { geoService } from "@/services/geo.service";
import { useAuthStore } from "@/stores/auth.store";
import { toast } from "@/components/ui";
import type { ItemKind } from "@/types/item";
import type { TimeWindow } from "@/types/common";

export const businessKeys = {
  all: ["business"] as const,
  listing: (id: string) => ["business", "listing", id] as const,
  stats: (w: TimeWindow) => ["business", "stats", w] as const,
  items: (id: string, kind?: ItemKind) => ["business", "items", id, kind ?? "all"] as const,
  item: (id: string) => ["business", "item", id] as const,
  itemStats: (id: string) => ["business", "item-stats", id] as const,
  leads: (tab: LeadTab) => ["business", "leads", tab] as const,
  reviews: (id: string) => ["business", "reviews", id] as const,
  history: (id: string) => ["business", "history", id] as const,
  draft: ["business", "draft"] as const,
  followers: (id: string) => ["business", "followers", id] as const,
  response: ["business", "response"] as const,
  plan: ["business", "plan"] as const,
  threads: ["business", "threads"] as const,
};

/** Offline saves always show the BL 4.21.3 "Any" message; otherwise the server's plain reason (BL 3.8A.5). */
const errMsg = (e: unknown) => {
  if ((typeof navigator !== "undefined" && !navigator.onLine) || (e instanceof ApiError && e.status === 0)) return OFFLINE_MESSAGE;
  return errorMessage(e, "Please try again.");
};

/** The signed-in account's listing ID; null for a USER with no listing. */
export function useListingId() {
  return useAuthStore((s) => s.user?.listingId ?? null);
}

export function useMyListing() {
  const id = useListingId();
  return useQuery({ queryKey: businessKeys.listing(id ?? "none"), queryFn: () => businessService.ownerListing(id!), enabled: !!id });
}

export function useListingStats(window: TimeWindow) {
  return useQuery({ queryKey: businessKeys.stats(window), queryFn: () => businessService.stats(window) });
}

export function useSaveListing() {
  const id = useListingId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<OwnerListing>) => businessService.saveListing(id!, patch),
    onSuccess: (l) => {
      qc.setQueryData(businessKeys.listing(l.id), { ...l });
      toast.success("Changes saved", "Your listing stays Live. The old value stays public until the new one passes the check.");
    },
    onError: (e) => toast.error("Couldn't save", errMsg(e)),
  });
}

/** Owner actions that return the updated listing (area question, Switch? cards, pin removal). */
export function useListingAction<A>(fn: (listingId: string, arg: A) => Promise<OwnerListing>, success?: string) {
  const id = useListingId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (arg: A) => fn(id!, arg),
    onSuccess: (l) => {
      qc.setQueryData(businessKeys.listing(l.id), { ...l });
      if (success) toast.success(success);
    },
    onError: (e) => toast.error("Couldn't save", errMsg(e)),
  });
}

export function useAppeal() {
  const id = useListingId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => businessService.appeal(id!),
    onSuccess: () => {
      toast.success("Appeal sent", "A moderator who was not involved decides within 7 days. Your listing stays as it is meanwhile.");
      qc.invalidateQueries({ queryKey: businessKeys.all });
    },
    onError: (e) => toast.error("Couldn't send the appeal", errMsg(e)),
  });
}

export function useFollowers() {
  const id = useListingId();
  return useQuery({ queryKey: businessKeys.followers(id ?? "none"), queryFn: () => businessService.followers(id!), enabled: !!id });
}

export function useResponseStats() {
  return useQuery({ queryKey: businessKeys.response, queryFn: businessService.responseStats });
}

export function useCityContext(cityId?: string) {
  return useQuery({ queryKey: ["business", "city", cityId ?? ""], queryFn: () => businessService.cityContext(cityId!), enabled: !!cityId, staleTime: Infinity });
}

export function useItems(kind?: ItemKind) {
  const id = useListingId();
  return useQuery({ queryKey: businessKeys.items(id ?? "none", kind), queryFn: () => businessService.items(id!, kind), enabled: !!id });
}

export function useItem(itemId: string) {
  return useQuery({ queryKey: businessKeys.item(itemId), queryFn: () => businessService.item(itemId) });
}

export function useItemStats() {
  const id = useListingId();
  return useQuery({ queryKey: businessKeys.itemStats(id ?? "none"), queryFn: () => businessService.itemStats(id!), enabled: !!id });
}

export function useItemActions() {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: businessKeys.all });
  const duplicate = useMutation({
    mutationFn: businessService.duplicateItem,
    onSuccess: () => { toast.success("Duplicated", "A new Draft was created from this item."); refresh(); },
    onError: (e) => toast.error("Couldn't duplicate", errMsg(e)),
  });
  const cancel = useMutation({
    mutationFn: businessService.cancelItem,
    onSuccess: () => { toast.success("Cancelled"); refresh(); },
    onError: (e) => toast.error("Couldn't cancel", errMsg(e)),
  });
  const remove = useMutation({
    mutationFn: businessService.deleteItem,
    onSuccess: () => { toast.success("Deleted"); refresh(); },
    onError: (e) => toast.error("Couldn't delete", errMsg(e)),
  });
  return { duplicate, cancel, remove };
}

export function useCreateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: OwnerItemInput) => businessService.createOwnerItem(input),
    onSuccess: () => { qc.invalidateQueries({ queryKey: businessKeys.all }); toast.success("Submitted", "It is being checked. Buy days in the NAAMPATA app to show it."); },
    onError: (e) => { const m = errMsg(e); toast.error("Couldn't submit", m, /switched off/i.test(m) ? { label: "Open Settings", href: "/account/business/settings" } : undefined); },
  });
}

export function useLeads(tab: LeadTab) {
  return useQuery({ queryKey: businessKeys.leads(tab), queryFn: () => businessService.leads(tab) });
}

/** Unread request count for the sidebar badge; refreshed every minute. */
export function useLeadUnread() {
  const id = useListingId();
  return useQuery({ queryKey: ["business", "leads-unread"] as const, queryFn: businessService.leadUnread, enabled: !!id, refetchInterval: 60_000, staleTime: 30_000 });
}

export function useMarkLeadsSeen() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: businessService.markLeadsSeen, onSuccess: () => qc.invalidateQueries({ queryKey: ["business", "leads-unread"] }) });
}

export function useLeadActions() {
  const qc = useQueryClient();
  const refresh = () => { qc.invalidateQueries({ queryKey: ["business", "leads"] }); qc.invalidateQueries({ queryKey: ["business", "leads-unread"] }); };
  const dismiss = useMutation({
    mutationFn: businessService.dismissLead,
    onSuccess: () => { toast.success("Request dismissed"); refresh(); },
    onError: (e) => toast.error("Couldn't dismiss", errMsg(e)),
  });
  const respond = useMutation({
    mutationFn: ({ id, message }: { id: string; message: string }) => businessService.respondToLead(id, message),
    onSuccess: () => { toast.success("Response sent", "A chat with the customer is open in Messages."); refresh(); },
    onError: (e) => toast.error("Couldn't respond", errMsg(e)),
  });
  const restore = useMutation({ mutationFn: businessService.restoreLead, onSuccess: refresh, onError: (e) => toast.error("Couldn't restore", errMsg(e)) });
  const clear = useMutation({ mutationFn: businessService.clearLeads, onSuccess: refresh, onError: (e) => toast.error("Couldn't clear", errMsg(e)) });
  const report = useMutation({ mutationFn: ({ id, reason }: { id: string; reason: string }) => businessService.reportLead(id, reason), onSuccess: () => toast.success("Report received"), onError: (e) => toast.error("Couldn't report", errMsg(e)) });
  const block = useMutation({ mutationFn: businessService.blockPoster, onSuccess: () => { toast.success("Blocked"); refresh(); }, onError: (e) => toast.error("Couldn't block", errMsg(e)) });
  return { dismiss, respond, restore, clear, report, block };
}

export function useOwnerReviews() {
  const id = useListingId();
  return useQuery({ queryKey: businessKeys.reviews(id ?? "none"), queryFn: () => businessService.reviews(id!), enabled: !!id });
}

export function useReplyToReview() {
  const id = useListingId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ reviewId, text }: { reviewId: string; text: string }) => businessService.replyToReview(id!, reviewId, text),
    onSuccess: () => { toast.success("Reply posted"); qc.invalidateQueries({ queryKey: businessKeys.reviews(id!) }); },
    onError: (e) => toast.error("Couldn't post reply", errMsg(e)),
  });
}

export function useListingHistory() {
  const id = useListingId();
  return useQuery({ queryKey: businessKeys.history(id ?? "none"), queryFn: () => businessService.history(id!), enabled: !!id });
}

export function useDraft() {
  return useQuery({ queryKey: businessKeys.draft, queryFn: businessService.getDraft });
}

export function useSaveDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: ListingDraft) => businessService.saveDraft(d),
    onSuccess: (d) => qc.setQueryData(businessKeys.draft, d),
    onError: (e) => toast.error("Couldn't save this step", errMsg(e)),
  });
}

export function useSubmitDraft() {
  const patchUser = useAuthStore((s) => s.patchUser);
  return useMutation({
    mutationFn: (consents: ListingConsent[]) => businessService.submitDraft(consents),
    onSuccess: (r) => patchUser({ listingId: r.listingId }),
    onError: (e) => toast.error("Couldn't publish", errMsg(e)),
  });
}

export function useDeleteDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: businessService.deleteDraft,
    onSuccess: () => {
      qc.setQueryData(businessKeys.draft, null);
      toast.success("Draft deleted");
    },
    onError: (e) => toast.error("Couldn't delete the draft", errMsg(e)),
  });
}

export function useSwitchPlan() {
  const id = useListingId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (plan: "FREE" | "PAID") => planService.switchPlan(id!, plan),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: businessKeys.listing(r.id) });
      void qc.invalidateQueries({ queryKey: businessKeys.plan });
      toast.success(r.plan === "PAID" ? "You are now on the Paid plan" : "You are now on the Free plan");
    },
    onError: (e) => toast.error("Couldn't switch plan", errMsg(e)),
  });
}

export function usePlanData(countryCode: string) {
  const pricing = useQuery({ queryKey: [...businessKeys.plan, "pricing", countryCode], queryFn: () => planService.pricing(countryCode) });
  const features = useQuery({ queryKey: [...businessKeys.plan, "features"], queryFn: planService.features });
  const subscription = useQuery({ queryKey: [...businessKeys.plan, "subscription"], queryFn: planService.subscription });
  return { pricing, features, subscription };
}

export function useListingThreads() {
  const id = useListingId();
  return useQuery({
    queryKey: businessKeys.threads,
    // Every chat customers started with a business this account runs; the server decides which those are.
    queryFn: () => chatService.businessThreads(id!),
    enabled: !!id,
    refetchInterval: 10_000,
    refetchOnMount: "always",
  });
}

export function useListingLifecycle() {
  const id = useListingId();
  const qc = useQueryClient();
  const patchUser = useAuthStore((s) => s.patchUser);
  const setActive = useMutation({
    mutationFn: (active: boolean) => businessService.setActive(id!, active),
    onSuccess: (_, active) => {
      toast.success(active ? "Listing switched back on" : "Listing switched off", active ? "It is public again." : "It is hidden from customers until you switch it back on.");
      qc.invalidateQueries({ queryKey: businessKeys.all });
    },
    onError: (e) => toast.error("Couldn't change the listing", errMsg(e)),
  });
  const remove = useMutation({
    mutationFn: (typedName: string) => businessService.deleteListing(id!, typedName),
    onSuccess: () => {
      toast.success("Listing deleted");
      qc.removeQueries({ queryKey: businessKeys.all });
      patchUser({ listingId: null });
    },
    onError: (e) => toast.error("Couldn't delete", errMsg(e)),
  });
  return { setActive, remove };
}

/** Same hook and cache as every other screen: see `@/hooks/use-categories`. */
export { useCategories } from "@/hooks/use-categories";
export function useLanguageList() {
  return useQuery({ queryKey: ["business", "languages"], queryFn: categoryService.languages, staleTime: Infinity });
}
export function useAmenityGroups() {
  return useQuery({ queryKey: ["business", "amenities"], queryFn: categoryService.amenityGroups, staleTime: Infinity });
}
export function useCountries() {
  return useQuery({ queryKey: ["business", "countries"], queryFn: geoService.countries, staleTime: Infinity });
}
export function usePlaces(countryCode: string) {
  return useQuery({ queryKey: ["business", "places", countryCode], queryFn: () => geoService.places(countryCode), enabled: !!countryCode, staleTime: Infinity });
}
