import { describe, expect, it } from "vitest";
import {
  isoToUk,
  isTimeValue,
  readDateInput,
  readTimeInput,
} from "@/lib/date-input";

describe("date input", () => {
  it.each([
    ["2", "2"],
    ["20", "20"],
    ["201", "20.1"],
    ["2012", "20.12"],
    ["20122026", "2026-12-20"],
    ["20.12.2026", "2026-12-20"],
    ["5.", "05"],
    ["05.1.", "05.01"],
    ["2026-12-20", "2026-12-20"],
    ["31.02.2027", "31.02.2027"],
    ["", ""],
  ])("reads %s as %s", (raw, expected) => {
    expect(readDateInput(raw)).toBe(expected);
  });

  it("shows ISO dates the Ukrainian way and leaves drafts alone", () => {
    expect(isoToUk("2026-12-20")).toBe("20.12.2026");
    expect(isoToUk("20.12")).toBe("20.12");
  });

  it.each([
    ["9:", "09"],
    ["183", "18:3"],
    ["18:30", "18:30"],
    ["1830", "18:30"],
  ])("reads time %s as %s", (raw, expected) => {
    expect(readTimeInput(raw)).toBe(expected);
  });

  it("accepts only 24-hour time", () => {
    expect(isTimeValue("23:59")).toBe(true);
    expect(isTimeValue("24:00")).toBe(false);
    expect(isTimeValue("18:3")).toBe(false);
  });
});
