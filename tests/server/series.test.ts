import { describe, expect, it } from "vitest";
import { formatKyiv, toUtcFromKyiv } from "@/lib/dates";
import { buildSeriesDates } from "@/server/events/series";

const kyiv = (d: Date) => formatKyiv(d, "dd.MM.yyyy HH:mm");

describe("series dates", () => {
  it("weekly x4 from 2026-12-19 12:00 Kyiv", () => {
    const first = toUtcFromKyiv("2026-12-19", "12:00");
    const dates = buildSeriesDates(first, "WEEKLY", 4);
    expect(dates.map(kyiv)).toEqual([
      "19.12.2026 12:00",
      "26.12.2026 12:00",
      "02.01.2027 12:00",
      "09.01.2027 12:00",
    ]);
  });

  it("weekly across DST keeps 12:00 Kyiv", () => {
    const first = toUtcFromKyiv("2027-03-20", "12:00");
    const dates = buildSeriesDates(first, "WEEKLY", 3);
    expect(dates.map(kyiv)).toEqual([
      "20.03.2027 12:00",
      "27.03.2027 12:00",
      "03.04.2027 12:00",
    ]);
    expect(dates[0].toISOString()).toBe("2027-03-20T10:00:00.000Z");
    expect(dates[2].toISOString()).toBe("2027-04-03T09:00:00.000Z");
  });

  it("monthly on the 31st clamps to the month's last day", () => {
    const first = toUtcFromKyiv("2027-01-31", "18:30");
    const dates = buildSeriesDates(first, "MONTHLY", 3);
    expect(dates.map(kyiv)).toEqual([
      "31.01.2027 18:30",
      "28.02.2027 18:30",
      "31.03.2027 18:30",
    ]);
  });

  it("count 1 or 27 → VALIDATION", () => {
    const first = toUtcFromKyiv("2026-12-19", "12:00");
    expect(() => buildSeriesDates(first, "WEEKLY", 1)).toThrow(
      expect.objectContaining({ code: "VALIDATION" }),
    );
    expect(() => buildSeriesDates(first, "WEEKLY", 27)).toThrow(
      expect.objectContaining({ code: "VALIDATION" }),
    );
  });
});
