/** Whole-number saving of the yearly price against 12 monthly payments; null unless it is a positive whole percent. */
export function savePercent(monthlyMinor: number, yearlyMinor: number): number | null {
  if (!(monthlyMinor > 0) || !(yearlyMinor > 0)) return null;
  const pct = ((monthlyMinor * 12 - yearlyMinor) / (monthlyMinor * 12)) * 100;
  const rounded = Math.round(pct);
  return rounded > 0 ? rounded : null;
}
