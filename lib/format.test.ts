import { describe, expect, it } from "vitest";
import { lastSharedDay, percentGap, shortUtcDay } from "./format";

describe("percentGap", () => {
  it("signs the gap from the second figure", () => {
    expect(percentGap(38.5, 38.1)).toBe("+1.0%");
    expect(percentGap(88, 100)).toBe("-12.0%");
  });

  it("reads an exact match as no gap", () => {
    expect(percentGap(5, 5)).toBe("+0.0%");
  });
});

describe("lastSharedDay", () => {
  const days = (...dates: number[]) => dates.map((date) => ({ date }));

  it("picks the newest day both series have", () => {
    expect(lastSharedDay(days(100, 200, 300), days(200, 300, 400))).toBe(300);
    // theirs runs a day behind ours
    expect(lastSharedDay(days(100, 200, 300), days(100, 200))).toBe(200);
  });

  it("is null when they share no day", () => {
    expect(lastSharedDay(days(100), days(200))).toBeNull();
    expect(lastSharedDay(days(100), [])).toBeNull();
  });
});

describe("shortUtcDay", () => {
  it("names the UTC day", () => {
    expect(shortUtcDay(Date.UTC(2026, 11, 2) / 1000)).toBe("2 Dec");
  });
});
