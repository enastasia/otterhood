import { kyivParts, kyivWallToUtc } from "@/lib/dates";
import { DomainError } from "../errors";

export const SERIES_MIN = 2;
export const SERIES_MAX = 26;

const daysInMonth = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 0)).getUTCDate();

export function buildSeriesDates(
  first: Date,
  frequency: "WEEKLY" | "MONTHLY",
  count: number,
): Date[] {
  if (!Number.isInteger(count) || count < SERIES_MIN || count > SERIES_MAX) {
    throw new DomainError("VALIDATION", "Series count out of range", {
      messageUk: `У серії може бути від ${SERIES_MIN} до ${SERIES_MAX} занять`,
    });
  }
  const p = kyivParts(first);
  return Array.from({ length: count }, (_, i) => {
    if (frequency === "WEEKLY") {
      const day = new Date(Date.UTC(p.year, p.month - 1, p.day + 7 * i));
      return kyivWallToUtc(
        day.getUTCFullYear(),
        day.getUTCMonth() + 1,
        day.getUTCDate(),
        p.hour,
        p.minute,
      );
    }
    const m0 = p.month - 1 + i;
    const year = p.year + Math.floor(m0 / 12);
    const month = (m0 % 12) + 1;
    const day = Math.min(p.day, daysInMonth(year, month));
    return kyivWallToUtc(year, month, day, p.hour, p.minute);
  });
}
