import { describe, expect, it } from "vitest";
import {
  editConditionConfig,
  isGermanPublicHoliday,
  isValidTimeZone,
  isWithinTimeWindow,
  listTimeZones,
  minutesInTimeZone,
  withConditionTimezone,
} from "./time-of-day";

const at = (iso: string) => new Date(iso);

describe("time_of_day evaluation", () => {
  it("reads the wall clock of the given zone, not the server's", () => {
    expect(minutesInTimeZone(at("2026-01-15T23:30:00Z"), "UTC")).toBe(23 * 60 + 30);
    expect(minutesInTimeZone(at("2026-01-15T23:30:00Z"), "Asia/Seoul")).toBe(8 * 60 + 30);
    expect(minutesInTimeZone(at("2026-01-15T00:05:00Z"), "America/Sao_Paulo")).toBe(21 * 60 + 5);
  });

  it("reports midnight as 0 minutes", () => {
    expect(minutesInTimeZone(at("2026-01-15T00:00:00Z"), "UTC")).toBe(0);
  });

  it("handles over-midnight windows in the account's zone", () => {
    const night = "18:00-09:00";
    expect(isWithinTimeWindow(night, at("2026-01-15T10:00:00Z"), "Asia/Seoul")).toBe(true);
    expect(isWithinTimeWindow(night, at("2026-01-15T10:00:00Z"), "UTC")).toBe(false);
    expect(isWithinTimeWindow(night, at("2026-01-15T20:00:00Z"), "UTC")).toBe(true);
  });

  it("handles same-day windows with an exclusive end", () => {
    expect(isWithinTimeWindow("09:00-17:00", at("2026-01-15T09:00:00Z"), "UTC")).toBe(true);
    expect(isWithinTimeWindow("09:00-17:00", at("2026-01-15T17:00:00Z"), "UTC")).toBe(false);
  });

  it("falls back to UTC when the condition has no time zone", () => {
    expect(isWithinTimeWindow("18:00-09:00", at("2026-01-15T10:00:00Z"), undefined)).toBe(false);
    expect(isWithinTimeWindow("18:00-09:00", at("2026-01-15T19:00:00Z"), undefined)).toBe(true);
  });

  it("never matches an invalid zone or a malformed window", () => {
    expect(isWithinTimeWindow("18:00-09:00", at("2026-01-15T19:00:00Z"), "Mars/Base")).toBe(false);
    expect(isWithinTimeWindow("18:00", at("2026-01-15T19:00:00Z"), "UTC")).toBe(false);
  });
});

describe("time zone helpers", () => {
  it("validates IANA names", () => {
    expect(isValidTimeZone("Europe/Vilnius")).toBe(true);
    expect(isValidTimeZone("UTC")).toBe(true);
    expect(isValidTimeZone("Mars/Base")).toBe(false);
    expect(isValidTimeZone("")).toBe(false);
    expect(isValidTimeZone(3)).toBe(false);
  });

  it("lists UTC first and keeps the current value selectable", () => {
    const zones = listTimeZones("Europe/Vilnius");
    expect(zones[0]).toBe("UTC");
    expect(zones).toContain("Europe/Vilnius");
    expect(new Set(zones).size).toBe(zones.length);
  });

  it("stamps a time zone only on time_of_day conditions that lack one", () => {
    expect(withConditionTimezone({ subject: "time_of_day", operand: "18:00-09:00" }, "Asia/Seoul"))
      .toEqual({ subject: "time_of_day", operand: "18:00-09:00", timezone: "Asia/Seoul" });
    expect(withConditionTimezone({ subject: "time_of_day", timezone: "UTC" }, "Asia/Seoul"))
      .toEqual({ subject: "time_of_day", timezone: "UTC" });
    expect(withConditionTimezone({ subject: "tag_presence" }, "Asia/Seoul"))
      .toEqual({ subject: "tag_presence" });
  });

  it("defaults the zone when an edit turns a condition into time_of_day", () => {
    expect(editConditionConfig({ subject: "tag_presence" }, { subject: "time_of_day" }, "Europe/Vilnius"))
      .toMatchObject({ subject: "time_of_day", timezone: "Europe/Vilnius" });
    expect(editConditionConfig({ subject: "time_of_day", timezone: "UTC" }, { timezone: "Asia/Seoul" }, "Europe/Vilnius"))
      .toMatchObject({ timezone: "Asia/Seoul" });
  });
});

describe("time_of_day weekend and holiday flags", () => {
  const zone = "Europe/Berlin";
  const op = "20:00-08:00 +weekend +holidays";

  it("keeps the plain window behaviour on a working day", () => {
    // Tuesday 2027-01-05
    expect(isWithinTimeWindow(op, at("2027-01-05T11:00:00Z"), zone)).toBe(false);
    expect(isWithinTimeWindow(op, at("2027-01-05T20:30:00Z"), zone)).toBe(true);
    expect(isWithinTimeWindow(op, at("2027-01-05T05:00:00Z"), zone)).toBe(true);
  });

  it("is true all day on Saturday and Sunday", () => {
    expect(isWithinTimeWindow(op, at("2027-01-09T11:00:00Z"), zone)).toBe(true);
    expect(isWithinTimeWindow(op, at("2027-01-10T14:00:00Z"), zone)).toBe(true);
    // without the flag a weekend noon stays outside the window
    expect(isWithinTimeWindow("20:00-08:00", at("2027-01-09T11:00:00Z"), zone)).toBe(false);
  });

  it("uses the zone's calendar day, not UTC's", () => {
    // Friday 23:30 UTC is already Saturday 00:30 in Berlin
    expect(isWithinTimeWindow("09:00-10:00 +weekend", at("2027-01-08T23:30:00Z"), zone)).toBe(true);
    // Sunday 23:30 UTC is already Monday 00:30 in Berlin
    expect(isWithinTimeWindow("09:00-10:00 +weekend", at("2027-01-10T23:30:00Z"), zone)).toBe(false);
  });

  it("is true all day on nationwide German holidays", () => {
    // Friday 2027-01-01 (Neujahr), Friday 2027-03-26 (Karfreitag),
    // Monday 2027-03-29 (Ostermontag), Thursday 2027-05-06 (Himmelfahrt),
    // Monday 2027-05-17 (Pfingstmontag)
    for (const day of ["2027-01-01", "2027-03-26", "2027-03-29", "2027-05-06", "2027-05-17"]) {
      expect(isWithinTimeWindow(op, at(`${day}T11:00:00Z`), zone)).toBe(true);
    }
    // an ordinary Thursday
    expect(isWithinTimeWindow(op, at("2027-04-08T11:00:00Z"), zone)).toBe(false);
  });

  it("knows the movable feasts of other years", () => {
    expect(isGermanPublicHoliday({ year: 2026, month: 4, day: 3 })).toBe(true); // Karfreitag 2026
    expect(isGermanPublicHoliday({ year: 2026, month: 4, day: 6 })).toBe(true); // Ostermontag 2026
    expect(isGermanPublicHoliday({ year: 2028, month: 4, day: 14 })).toBe(true); // Karfreitag 2028
    expect(isGermanPublicHoliday({ year: 2027, month: 10, day: 31 })).toBe(false); // Reformationstag: not nationwide
  });

  it("accepts flags without a window and ignores unknown flags", () => {
    expect(isWithinTimeWindow("+weekend", at("2027-01-09T11:00:00Z"), zone)).toBe(true);
    expect(isWithinTimeWindow("+weekend", at("2027-01-05T11:00:00Z"), zone)).toBe(false);
    expect(isWithinTimeWindow("20:00-08:00 +nonsense", at("2027-01-05T11:00:00Z"), zone)).toBe(false);
  });
});
