import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import { delay, fail } from "./mock/delay";
import { appNotifications, messages, threads } from "./mock/account.data";
import { absoluteMediaUrl } from "./mappers";
import { uploadService } from "./upload.service";
import type { ChatMessage, ChatThread, Review } from "@/types/engagement";

/** Illustrative stand-in for the chat subset of the banned-word list (CH 8.1); the real list lives on the server. */
const BANNED = ["scamword"];
const sent: number[] = [];
let ackedSafety = false;
const reportedChats = new Set<string>();
/** Mock: reviewers who already have a chat with the listing (CH 2.2 one chat per account-listing pair). */
const reviewerChats = new Set<string>();
/** Mock switch for CH 8.4 (the listing's account has a chat restriction). */
const mockChatRestricted = false;
const reviewerKey = (listingId: string, r: Pick<Review, "authorId" | "authorName">) => `${listingId}:${r.authorId ?? r.authorName}`;

/** CH 2.4.5: every condition that hides "Message privately". */
export function canMessageReviewer(r: Review, ctx: { listingLive: boolean; chatRestricted?: boolean; chatExists?: boolean }): boolean {
  return (
    r.state === "PUBLISHED" &&
    ctx.listingLive &&
    !ctx.chatRestricted &&
    !ctx.chatExists &&
    !r.reviewerBlocked &&
    (r.reviewerAccount ?? "ACTIVE") === "ACTIVE"
  );
}

/** Chat rows as the API returns them (`/chats`). */
interface ApiThread {
  id: string;
  businessId: string;
  businessName: string;
  userName: string;
  side: "USER" | "BUSINESS";
  lastMessage: string | null;
  lastMessageAt: string;
  unread: number;
}
interface ApiMessage { id: string; threadId: string; text: string | null; imageUrl?: string | null; fromMe: boolean; sentAt: string }

const toThread = (t: ApiThread): ChatThread => ({
  id: t.id,
  listingId: t.businessId,
  listingName: t.businessName,
  // The customer sees the business; a business member sees the customer.
  counterpartName: t.side === "USER" ? t.businessName : t.userName,
  lastMessage: t.lastMessage ?? "",
  lastMessageAt: t.lastMessageAt,
  unread: t.unread,
  archived: false,
  state: "OPEN",
});
const toMessage = (m: ApiMessage): ChatMessage => ({ id: m.id, threadId: m.threadId, fromMe: m.fromMe, text: m.text ?? "", images: m.imageUrl ? [absoluteMediaUrl(m.imageUrl)] : [], sentAt: m.sentAt, status: "SENT" });
const noBackend = <T>(what: string): Promise<T> => fail(501, "NOT_AVAILABLE", `${what} is not available yet.`);
const ACK_KEY = "naampata:chat-safety";

export const chatService = {
  /**
   * Starts (or continues) a chat with a business with a first message. Real API: `POST /chats`, one thread per
   * customer and business. Guests must sign in before calling it.
   */
  async startChat(input: { businessId: string; businessName: string; text: string; file?: File }): Promise<ChatThread> {
    const text = input.text.trim();
    if (!text && !input.file) return fail(400, "EMPTY", "Write a message or add a photo.");
    if (!useMocks) {
      const imageUrl = input.file ? (await uploadService.image(input.file)).url : undefined;
      return toThread(await api.post<ApiThread>("/chats", { businessId: input.businessId, ...(text ? { text } : {}), ...(imageUrl ? { imageUrl } : {}) }));
    }
    const existing = threads.find((t) => t.listingId === input.businessId);
    const now = new Date().toISOString();
    const t: ChatThread = existing ?? { id: `t-${Date.now()}`, listingId: input.businessId, listingName: input.businessName, counterpartName: input.businessName, lastMessage: text, lastMessageAt: now, unread: 0, archived: false, state: "OPEN" };
    if (!existing) threads.unshift(t);
    t.lastMessage = text;
    t.lastMessageAt = now;
    messages.push({ id: `m-${Date.now()}`, threadId: t.id, fromMe: true, text, images: [], sentAt: now, status: "SENT" });
    return delay(t, 200);
  },
  /** CH 4.3: the first-chat popup is shown once per account, on any device. */
  safetyAcknowledged(): Promise<boolean> {
    if (useMocks) return delay(ackedSafety, 0);
    try { return Promise.resolve(window.localStorage.getItem(ACK_KEY) === "1"); } catch { return Promise.resolve(false); }
  },
  acknowledgeSafety(): Promise<void> {
    if (useMocks) { ackedSafety = true; return delay(undefined, 0); }
    try { window.localStorage.setItem(ACK_KEY, "1"); } catch { /* private mode: asked again next time */ }
    return Promise.resolve();
  },
  /** CH 6.6: blocks work in both directions; the other side is never told why. */
  block(threadId: string): Promise<void> {
    if (useMocks) { const t = threads.find((x) => x.id === threadId); if (t) t.state = "READ_ONLY"; return delay(undefined); }
    return noBackend("Blocking a chat");
  },
  /** CH 8.3: one report per account per chat per 7 days; sends the last 50 messages to moderators. */
  report(threadId: string): Promise<void> {
    if (useMocks) {
      if (reportedChats.has(threadId)) return fail(409, "ALREADY_REPORTED", "You have already reported this chat. A moderator will review it.");
      reportedChats.add(threadId);
      return delay(undefined);
    }
    return noBackend("Reporting a chat");
  },
  /** Which reviews of this listing still offer "Message privately" (CH 2.4.1, 2.4.5). */
  reviewersMessageable(listingId: string, listingLive: boolean, reviews: Review[]): Promise<Record<string, boolean>> {
    if (useMocks) {
      const out: Record<string, boolean> = {};
      for (const r of reviews) out[r.id] = canMessageReviewer(r, { listingLive, chatRestricted: mockChatRestricted, chatExists: reviewerChats.has(reviewerKey(listingId, r)) });
      return delay(out, 100);
    }
    return Promise.resolve({}); // NO BACKEND YET: private messages to reviewers
  },
  /**
   * CH 2.4.2: opens the chat and sends the listing's ONE message (all CH 8.1 checks apply). Counts as one
   * new chat (CH 2.4.6) and notifies the reviewer with row 7 instead of row 1 (CH 10).
   */
  async startReviewChat(input: { listingId: string; listingName: string; review: Review; text: string }): Promise<ChatThread> {
    if (useMocks) {
      const key = reviewerKey(input.listingId, input.review);
      if (reviewerChats.has(key)) return fail(409, "CHAT_EXISTS", "You already have a chat with this person.");
      if (BANNED.some((w) => input.text.toLowerCase().includes(w))) return fail(422, "WORD", "This message contains a word we don't allow.");
      reviewerChats.add(key);
      const now = new Date().toISOString();
      const t: ChatThread = {
        id: `t-${Date.now()}`, listingId: input.listingId, listingName: input.listingName, counterpartName: input.review.authorName, lastMessage: input.text, lastMessageAt: now, unread: 0, archived: false, state: "OPEN",
        reviewOutreach: { side: "LISTING", listingName: input.listingName, displayName: input.review.authorName, replied: false },
      };
      threads.unshift(t);
      messages.push({ id: `m-${Date.now()}`, threadId: t.id, fromMe: true, text: input.text, images: [], sentAt: now, status: "SENT" });
      appNotifications.unshift({ id: `n-${Date.now()}`, category: "CHAT", title: "New message", body: `${input.listingName} sent you a message about your review.`, href: `/account/messages?thread=${t.id}`, read: false, createdAt: now });
      return delay(t, 300);
    }
    return noBackend("Messaging a reviewer");
  },
  async threads(filter: "all" | "unread" | "archived"): Promise<ChatThread[]> {
    if (useMocks) {
      const rows = threads.filter((t) => (filter === "archived" ? t.archived : !t.archived && (filter === "all" || t.unread > 0)));
      return delay(rows);
    }
    if (filter === "archived") return [];
    // The chats I started as a customer, plus the ones customers started with the business I help run.
    // The business list is empty for accounts that run no business, so it is always asked for (the account's
    // cached `listingId` can be stale or point at a different business than the one the customer wrote to).
    const [mine, theirs] = await Promise.all([
      api.page<ApiThread>("/chats", { query: { limit: 100 } }),
      api.page<ApiThread>("/chats/business", { query: { limit: 100 } }).catch(() => ({ items: [] as ApiThread[] })),
    ]);
    const rows = [...mine.items, ...theirs.items].map(toThread).sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    return filter === "unread" ? rows.filter((t) => t.unread > 0) : rows;
  },
  /** Owner inbox: chats customers started with the business(es) this account runs. */
  async businessThreads(listingId: string): Promise<ChatThread[]> {
    if (useMocks) return (await this.threads("all")).filter((t) => t.listingId === listingId);
    const res = await api.page<ApiThread>("/chats/business", { query: { limit: 100 } });
    return res.items.map(toThread);
  },
  async messages(threadId: string): Promise<ChatMessage[]> {
    if (useMocks) {
      const t = threads.find((x) => x.id === threadId);
      if (t) t.unread = 0;
      return delay(messages.filter((m) => m.threadId === threadId));
    }
    return (await api.page<ApiMessage>(`/chats/${threadId}/messages`, { query: { limit: 100 } })).items.map(toMessage);
  },
  async send(threadId: string, text: string, files: File[] = []): Promise<ChatMessage> {
    if (useMocks) {
      if (typeof navigator !== "undefined" && !navigator.onLine) return fail(0, "OFFLINE", "You're offline.");
      // CH 2.4.2: the listing's box is locked until the reviewer replies.
      const th = threads.find((x) => x.id === threadId);
      if (th?.reviewOutreach?.side === "LISTING" && !th.reviewOutreach.replied) return fail(403, "LOCKED", `You can write again when ${th.reviewOutreach.displayName} replies.`);
      if (BANNED.some((w) => text.toLowerCase().includes(w))) return fail(422, "WORD", "This message contains a word we don't allow.");
      if (/bit.ly|tinyurl/i.test(text)) return fail(422, "LINK", "This link can't be sent."); // stand-in for the full link check (CH 8.1)
      const now = Date.now();
      while (sent.length && now - sent[0] > 60000) sent.shift();
      // CH 6.2: the 21st message in a minute is refused; repeated text stays allowed.
      if (sent.length >= 20) return fail(429, "RATE", "Please wait 60 seconds.");
      sent.push(now);
    }
    // CH: 1-5 photos per message (mocks); the live API takes one.
    if (files.length > 5) return fail(422, "IMAGES", "You can send up to 5 photos at once.");
    const images = useMocks ? files.map((f) => URL.createObjectURL(f)) : [];
    const msg: ChatMessage = { id: `m-${Date.now()}`, threadId, fromMe: true, text, images, sentAt: new Date().toISOString(), status: "SENT" };
    if (useMocks) {
      messages.push(msg);
      const t = threads.find((x) => x.id === threadId);
      if (t) {
        if (t.reviewOutreach?.side === "REVIEWER") t.reviewOutreach.replied = true;
        t.lastMessage = text || "Photo";
        t.lastMessageAt = msg.sentAt;
      }
      return delay(msg, 200);
    }
    // Live API: one photo per message, uploaded first (`POST /uploads`), then sent as `imageUrl`.
    if (files.length > 1) return fail(422, "IMAGES", "You can send one photo per message.");
    const body = text.trim();
    if (!body && files.length === 0) return fail(400, "EMPTY", "Write a message or add a photo.");
    const imageUrl = files[0] ? (await uploadService.image(files[0])).url : undefined;
    return toMessage(await api.post<ApiMessage>(`/chats/${threadId}/messages`, { ...(body ? { text: body } : {}), ...(imageUrl ? { imageUrl } : {}) }));
  },
  setArchived(threadId: string, archived: boolean): Promise<void> {
    if (useMocks) {
      const t = threads.find((x) => x.id === threadId);
      if (t) t.archived = archived;
      return delay(undefined);
    }
    return noBackend("Archiving a chat");
  },
};
