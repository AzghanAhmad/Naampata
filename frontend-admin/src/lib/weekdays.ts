/** Monday to Friday only; public holidays are not modelled (Rulebook 3.10.9 counts weekdays). */
const isWeekday = (d: Date) => d.getUTCDay() !== 0 && d.getUTCDay() !== 6;

/** The date `n` weekdays after the day a copyright appeal was received (that day is day 0, Rulebook 3.10.9). */
export function addWeekdays(fromIso: string, n: number): Date {
  const d = new Date(fromIso);
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (isWeekday(d)) left -= 1;
  }
  return d;
}

/** Weekdays still to pass before the hold ends; 0 once it has ended. */
export function weekdaysLeft(receivedIso: string, holdDays: number, now = new Date()): number {
  const end = addWeekdays(receivedIso, holdDays);
  const d = new Date(now);
  let count = 0;
  while (d.getTime() < end.getTime() && count < 400) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (isWeekday(d)) count += 1;
  }
  return count;
}
