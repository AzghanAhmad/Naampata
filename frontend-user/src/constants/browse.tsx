import { ClipboardList, MapPin, Megaphone, Store } from "lucide-react";

export const q = (term: string) => `/search?q=${encodeURIComponent(term)}`;

/** Rotating banner on the landing page. */
export const HERO_SLIDES = [
  { title: "List My Business, free", text: "Reach people searching nearby. Set up your profile in a few minutes.", cta: "List My Business", href: "/business", icon: Store, tone: "from-navy-900 to-navy-700" },
  { title: "Need something done?", text: "Post a request and matching businesses will come to you.", cta: "Post a request", href: "/account/requests/new", icon: ClipboardList, tone: "from-brand-600 to-brand-500" },
  { title: "Find trusted pros nearby", text: "Compare reviews, check hours and contact them directly.", cta: "Start searching", href: "/search", icon: MapPin, tone: "from-navy-800 to-navy-600" },
  { title: "Offers, events and auctions", text: "See what local businesses are running this week.", cta: "How it works", href: "/how-it-works", icon: Megaphone, tone: "from-navy-900 to-brand-600" },
] as const;

/** Search suggestions (free-text terms, not categories). */
export const TRENDING = ["bakery", "plumber near me", "dentist", "mobile repair", "tutor", "car wash", "wedding photographer", "web design"] as const;

export const STATS = [
  { value: "10,000+", label: "Businesses Listed" },
  { value: "50,000+", label: "Active Users" },
  { value: "200+", label: "Active Cities" },
  { value: "120,000+", label: "Trust Reviews" },
] as const;
