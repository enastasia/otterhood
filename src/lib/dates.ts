export const KYIV_TZ = "Europe/Kyiv";

type Parts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekday: number;
};

const partsFmt = new Intl.DateTimeFormat("en-US", {
  timeZone: KYIV_TZ,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  weekday: "short",
  hourCycle: "h23",
});

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function kyivParts(d: Date): Parts {
  const get = (type: string) =>
    partsFmt.formatToParts(d).find((p) => p.type === type)?.value ?? "";
  return {
    year: Number(get("year")),
    month: Number(get("month")),
    day: Number(get("day")),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
    weekday: WEEKDAYS.indexOf(get("weekday")),
  };
}

function kyivOffset(d: Date): number {
  const p = kyivParts(d);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
  return asUtc - Math.floor(d.getTime() / 60_000) * 60_000;
}

export function kyivWallToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
): Date {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  let utc = naive - kyivOffset(new Date(naive));
  utc = naive - kyivOffset(new Date(utc));
  return new Date(utc);
}

export function toUtcFromKyiv(date: string, time: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return kyivWallToUtc(y, m, d, hh, mm);
}

const MONTHS_GEN = [
  "січня",
  "лютого",
  "березня",
  "квітня",
  "травня",
  "червня",
  "липня",
  "серпня",
  "вересня",
  "жовтня",
  "листопада",
  "грудня",
];
const WEEKDAYS_UK = [
  "неділя",
  "понеділок",
  "вівторок",
  "середа",
  "четвер",
  "пʼятниця",
  "субота",
];
const WEEKDAYS_SHORT_UK = ["нд", "пн", "вт", "ср", "чт", "пт", "сб"];

const pad = (n: number) => String(n).padStart(2, "0");

export function formatKyiv(d: Date, pattern: string): string {
  const p = kyivParts(d);
  return pattern.replace(/yyyy|MMMM|MM|dd|d|EEEE|EE|HH|mm/g, (t) => {
    switch (t) {
      case "yyyy":
        return String(p.year);
      case "MMMM":
        return MONTHS_GEN[p.month - 1];
      case "MM":
        return pad(p.month);
      case "dd":
        return pad(p.day);
      case "d":
        return String(p.day);
      case "EEEE":
        return WEEKDAYS_UK[p.weekday];
      case "EE":
        return WEEKDAYS_SHORT_UK[p.weekday];
      case "HH":
        return pad(p.hour);
      default:
        return pad(p.minute);
    }
  });
}

export function toKyivInputs(d: Date): { date: string; time: string } {
  return {
    date: formatKyiv(d, "yyyy-MM-dd"),
    time: formatKyiv(d, "HH:mm"),
  };
}

export function formatCardDate(d: Date): string {
  const s = formatKyiv(d, "EE, d MMMM · HH:mm");
  return s.charAt(0).toUpperCase() + s.slice(1);
}
