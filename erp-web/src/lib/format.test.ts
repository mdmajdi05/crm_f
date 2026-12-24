import { describe, expect, it } from "vitest";
import {
  formatBytes,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatNumber,
  initials,
  slugify,
  titleCase,
  truncate,
} from "@/lib/format";

describe("date formatting", () => {
  it("returns an em dash for missing or invalid values", () => {
    expect(formatDate(undefined)).toBe("—");
    expect(formatDateTime("not-a-date")).toBe("—");
  });

  it("formats ISO dates for the en-GB locale", () => {
    expect(formatDate("2026-12-16T10:30:00.000Z")).toMatch(/2026/);
    expect(formatDateTime("2026-12-16T10:30:00.000Z")).toMatch(/2026/);
  });
});

describe("number formatting", () => {
  it("formats currency and counts", () => {
    expect(formatCurrency(1234.5)).toBe("$1,234.50");
    expect(formatNumber(1000)).toBe("1,000");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2.0 KB");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.0 MB");
  });
});

describe("text helpers", () => {
  it("builds initials from the first two names", () => {
    expect(initials("Ayesha Khan")).toBe("AK");
    expect(initials("Lena")).toBe("L");
    expect(initials("  Marcus   Reed ")).toBe("MR");
  });

  it("truncates long values with an ellipsis", () => {
    expect(truncate("short", 10)).toBe("short");
    expect(truncate("a much longer value", 10)).toBe("a much lo…");
  });

  it("creates URL-safe slugs", () => {
    expect(slugify("Hydraulic Seals & Kits")).toBe("hydraulic-seals-kits");
    expect(slugify("  --Already--Slugged--  ")).toBe("already-slugged");
  });

  it("turns enum values into labels", () => {
    expect(titleCase("IN_PROGRESS")).toBe("In Progress");
    expect(titleCase("UNREVIEWED")).toBe("Unreviewed");
  });
});
