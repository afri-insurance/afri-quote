import { formatBirthDate as formatDay } from "@/lib/subscription/subscription-display";

/** Day in Cameroon, whatever the time zone of the server: "2026-12-25". */
export function dayInCameroon(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Douala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Same day some months later, or the last day of a shorter month. */
function addMonths(day: string, months: number): string {
  const [year, month, dayOfMonth] = day.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(dayOfMonth, lastDay)))
    .toISOString()
    .slice(0, 10);
}

/** The contract takes effect on the day it is paid; the waiting period starts then. */
export function contractDates(
  paidAt: Date,
  waitingPeriodMonths: number,
): { effectiveDate: string; waitingPeriodEnd: string } {
  const paidOn = dayInCameroon(paidAt);
  return {
    effectiveDate: formatDay(paidOn),
    waitingPeriodEnd: formatDay(addMonths(paidOn, waitingPeriodMonths)),
  };
}
