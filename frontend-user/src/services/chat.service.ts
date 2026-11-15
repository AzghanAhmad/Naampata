import { api } from "@/lib/api-client";
import { useMocks } from "@/config/env";
import { delay, fail } from "./mock/delay";
import { messages, threads } from "./mock/account.data";
import type { ChatMessage, ChatThread } from "@/types/engagement";

/** Illustrative stand-in for the chat subset of the banned-word list (CH 8.1); the real list lives on the server. */
const BANNED = ["scamword"];
const sent: number[] = [];
let ackedSafety = false;
const reportedChats = new Set<string>();

export const chatService = {
  /** CH 4.3: the first-chat popup is shown once per account, on any device. */
  safetyAcknowledged(): Promise<boolean> {
    if (useMocks) return delay(ackedSafety, 0);
    return api.get("/me/chat-safety");
  },
  acknowledgeSafety(): Promise<void> {
    if (useMocks) { ackedSafety = true; return delay(undefined, 0); }
    return api.post("/me/chat-safety");
  },
  /** CH 6.6: blocks work in both directions; the other side is never told why. */
  block(threadId: string): Promise<void> {
    if (useMocks) { const t = threads.find((x) => x.id === threadId); if (t) t.state = "READ_ONLY"; return delay(undefined); }
    return api.post(`/me/chats/${threadId}/block`);
  },
  /** CH 8.3: one report per account per chat per 7 days; sends the last 50 messages to moderators. */
  report(threadId: string): Promise<void> {
    if (useMocks) {
      if (reportedChats.has(threadId)) return fail(409, "ALREADY_REPORTED", "You have already reported this chat. A moderator will review it.");
      reportedChats.add(threadId);
      return delay(undefined);
    }
    return api.post(`/me/chats/${threadId}/report`);
  },
  threads(filter: "all" | "unread" | "archived"): Promise<ChatThread[]> {
    if (useMocks) {
      const rows = threads.filter((t) => (filter === "archived" ? t.archived : !t.archived && (filter === "all" || t.unread > 0)));
      return delay(rows);
    }
    return api.get("/me/chats", { query: { filter } });
  },
  messages(threadId: string): Promise<ChatMessage[]> {
    if (useMocks) {
      const t = threads.find((x) => x.id === threadId);
      if (t) t.unread = 0;
      return delay(messages.filter((m) => m.threadId === threadId));
    }
    return api.get(`/me/chats/${threadId}/messages`);
  },
  async send(threadId: string, text: string, files: File[] = []): Promise<ChatMessage> {
    if (useMocks) {
      if (typeof navigator !== "undefined" && !navigator.onLine) return fail(0, "OFFLINE", "You're offline.");
      if (BANNED.some((w) => text.toLowerCase().includes(w))) return fail(422, "WORD", "This message contains a word we don't allow.");
      if (/bit.ly|tinyurl/i.test(text)) return fail(422, "LINK", "This link can't be sent."); // stand-in for the full link check (CH 8.1)
      const now = Date.now();
      while (sent.length && now - sent[0] > 60000) sent.shift();
      // CH 6.2: the 21st message in a minute is refused; repeated text stays allowed.
      if (sent.length >= 20) return fail(429, "RATE", "Please wait 60 seconds.");
      sent.push(now);
    }
    // CH: 1-5 photos per message.
    if (files.length > 5) return fail(422, "IMAGES", "You can send up to 5 photos at once.");
    const images = useMocks ? files.map((f) => URL.createObjectURL(f)) : [];
    const msg: ChatMessage = { id: `m-${Date.now()}`, threadId, fromMe: true, text, images, sentAt: new Date().toISOString(), status: "SENT" };
    if (useMocks) {
      messages.push(msg);
      const t = threads.find((x) => x.id === threadId);
      if (t) {
        t.lastMessage = text || "Photo";
        t.lastMessageAt = msg.sentAt;
      }
      return delay(msg, 200);
    }
    // Chat photos are saved private and shown through short-lived signed links (TS 4.5.1).
    const uploaded = await Promise.all(files.map((f) => api.uploadFile<{ id: string }>(`/me/chats/${threadId}/images`, f)));
    return api.post(`/me/chats/${threadId}/messages`, { text, imageIds: uploaded.map((u) => u.id) });
  },
  setArchived(threadId: string, archived: boolean): Promise<void> {
    if (useMocks) {
      const t = threads.find((x) => x.id === threadId);
      if (t) t.archived = archived;
      return delay(undefined);
    }
    return api.patch(`/me/chats/${threadId}`, { archived });
  },
};
