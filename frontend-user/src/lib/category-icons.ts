import { Briefcase, Camera, Car, Coffee, Dumbbell, GraduationCap, Hotel, House, Laptop, PartyPopper, PawPrint, Pill, Scale, Scissors, ShoppingBasket, Smartphone, Smile, Sparkles, Stethoscope, Store, Truck, Utensils, Wrench, Zap, type LucideIcon } from "lucide-react";

/** Presentation only: the icon for a category is picked from its name, so a new admin-made category still gets a tile. */
const RULES: [RegExp, LucideIcon][] = [
  [/dent/, Smile], [/doctor|clinic|health|hospital/, Stethoscope], [/pharm/, Pill], [/gym|fitness/, Dumbbell],
  [/cafe|caf\u00e9|bakery|bakeries/, Coffee], [/restaurant|food|dining|fast food|cater/, Utensils],
  [/salon|spa|barber|beauty/, Scissors], [/plumb/, Wrench], [/electric/, Zap], [/mover/, Truck],
  [/mobile|computer|web|tech|\bit\b/, Laptop], [/phone/, Smartphone], [/tutor|school|educat|training|driving/, GraduationCap],
  [/auto|car |car$|repair|dealer/, Car], [/grocery|shopping|cloth|furniture|electronics/, ShoppingBasket],
  [/pet/, PawPrint], [/real estate|home|clean|paint/, House], [/lawyer|legal|account|consult|professional/, Scale],
  [/photo/, Camera], [/event|wedding|venue/, PartyPopper], [/hotel|travel/, Hotel], [/freelanc/, Briefcase], [/sparkle/, Sparkles],
];

export function categoryIcon(name: string): LucideIcon {
  const n = name.toLowerCase();
  return RULES.find(([re]) => re.test(n))?.[1] ?? Store;
}
