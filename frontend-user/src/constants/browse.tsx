import {
  Briefcase, Building2, CakeSlice, Camera, ChefHat, ClipboardList, Flower2, MapPin, Megaphone, Wind, Car, Coffee, Dumbbell, GraduationCap, Hotel, Laptop, PartyPopper, PawPrint, Pill, Scale,
  Scissors, ShoppingBasket, Smartphone, Smile, Sparkles, Stethoscope, Truck, Utensils, Wrench, Zap, House, Store,
} from "lucide-react";

export const q = (term: string) => `/search?q=${encodeURIComponent(term)}`;

/** Icon tiles on the landing page (two rows of ten on desktop). Links go to a search for the label. */
export const POPULAR_CATEGORIES = [
  { label: "Restaurants", icon: Utensils },
  { label: "Cafés", icon: Coffee },
  { label: "Salons & Spa", icon: Scissors },
  { label: "Dentists", icon: Smile },
  { label: "Doctors", icon: Stethoscope },
  { label: "Gyms", icon: Dumbbell },
  { label: "Plumbers", icon: Wrench },
  { label: "Electricians", icon: Zap },
  { label: "Auto Repair", icon: Car },
  { label: "Mobile Repair", icon: Smartphone },
  { label: "Tutoring", icon: GraduationCap },
  { label: "Web Design", icon: Laptop },
  { label: "Pharmacies", icon: Pill },
  { label: "Grocery", icon: ShoppingBasket },
  { label: "Movers", icon: Truck },
  { label: "Event Planners", icon: PartyPopper },
  { label: "Pet Shops", icon: PawPrint },
  { label: "Real Estate", icon: House },
  { label: "Lawyers", icon: Scale },
  { label: "Photographers", icon: Camera },
] as const;

/** Rotating banner on the landing page. */
export const HERO_SLIDES = [
  { title: "List your business, free", text: "Reach people searching nearby. Set up your profile in a few minutes.", cta: "List your business", href: "/business", icon: Store, tone: "from-navy-900 to-navy-700" },
  { title: "Need something done?", text: "Post a request and matching businesses will come to you.", cta: "Post a request", href: "/account/requests/new", icon: ClipboardList, tone: "from-brand-600 to-brand-500" },
  { title: "Find trusted pros nearby", text: "Compare reviews, check hours and contact them directly.", cta: "Start searching", href: "/search", icon: MapPin, tone: "from-navy-800 to-navy-600" },
  { title: "Offers, events and auctions", text: "See what local businesses are running this week.", cta: "How it works", href: "/how-it-works", icon: Megaphone, tone: "from-navy-900 to-brand-600" },
] as const;

/** Four promo cards beside the banner. */
export const PROMO_CARDS = [
  { title: "Home Services", text: "Get nearest pro", term: "Home Services", icon: House, tone: "bg-navy-700" },
  { title: "Health & Beauty", text: "Book now", term: "Health & Beauty", icon: Sparkles, tone: "bg-brand-600" },
  { title: "Automotive", text: "Find a mechanic", term: "Automotive", icon: Car, tone: "bg-navy-900" },
  { title: "Education", text: "Find tutors", term: "Education", icon: GraduationCap, tone: "bg-teal-700" },
] as const;

/** Grouped category cards on the search page (no query yet). */
export const CATEGORY_GROUPS = [
  { title: "Food & Drink", items: [{ label: "Restaurants", icon: Utensils }, { label: "Bakeries", icon: CakeSlice }, { label: "Cafés", icon: Coffee }] },
  { title: "Beauty & Spa", items: [{ label: "Beauty Parlors", icon: Sparkles }, { label: "Spa & Massage", icon: Flower2 }, { label: "Hair Salons", icon: Scissors }] },
  { title: "Repairs & Services", items: [{ label: "AC Service", icon: Wind }, { label: "Car Mechanic", icon: Car }, { label: "Mobile Repair", icon: Smartphone }] },
  { title: "Home & Daily Needs", items: [{ label: "Plumbers", icon: Wrench }, { label: "Grocery", icon: ShoppingBasket }, { label: "Electricians", icon: Zap }] },
  { title: "Events & Weddings", items: [{ label: "Venues", icon: Building2 }, { label: "Caterers", icon: ChefHat }, { label: "Photographers", icon: Camera }] },
  { title: "Health & Education", items: [{ label: "Dentists", icon: Smile }, { label: "Doctors", icon: Stethoscope }, { label: "Tutoring", icon: GraduationCap }] },
] as const;

export const QUICK_LINKS = ["Pet Shops", "Hotels", "Real Estate", "Dentists", "Gyms", "Loans", "Event Planners", "Driving Schools", "Movers", "Lawyers"] as const;

export const WIDE_SERVICES = [
  { label: "Hotels", icon: Hotel },
  { label: "Movers", icon: Truck },
  { label: "Lawyers", icon: Scale },
  { label: "Freelancers", icon: Briefcase },
  { label: "Cleaning", icon: Sparkles },
] as const;

export const TRENDING = ["bakery", "plumber near me", "dentist", "mobile repair", "tutor", "car wash", "wedding photographer", "web design"] as const;

export const STATS = [
  { value: "10,000+", label: "Businesses Listed" },
  { value: "50,000+", label: "Active Users" },
  { value: "200+", label: "Active Cities" },
  { value: "120,000+", label: "Trust Reviews" },
] as const;
