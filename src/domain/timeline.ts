/**
 * Countdown and pregnancy week for a YYYY-MM-DD due date, or null when the
 * date is blank or invalid (so the page never shows "NaN days").
 */
export function timeline(dueDate: string, now = Date.now()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) return null;
  const due = new Date(`${dueDate}T12:00:00`);
  if (Number.isNaN(due.getTime())) return null;
  const days = Math.max(0, Math.ceil((due.getTime() - now) / 864e5));
  const week = Math.min(40, Math.max(1, 40 - Math.ceil(days / 7)));
  const fruitSizes: Array<[number, string]> = [
    [8, "blueberry"],
    [12, "lime"],
    [16, "avocado"],
    [20, "banana"],
    [24, "ear of corn"],
    [28, "eggplant"],
    [32, "pineapple"],
    [36, "head of romaine"],
    [40, "watermelon"],
  ];
  const fruit = fruitSizes.reverse().find(([number]) => week >= number)?.[1] ?? "poppy seed";
  return { days, week, fruit };
}
