import { describe, expect, it } from "vitest";
import {
  classifyEmail,
  escapeHtml,
  isEmailAddress,
  sanitizeBlogHtml,
  sanitizeEmailHtml,
  splitFromAddress,
  textFromHtml,
} from "@/lib/sanitize";

describe("HTML sanitising", () => {
  it("removes scripts, event handlers and javascript URLs from email HTML", () => {
    const dirty =
      '<p onclick="steal()">Hello</p><script>alert(1)</script><a href="javascript:alert(2)">x</a><img src="x" onerror="boom()">';
    const clean = sanitizeEmailHtml(dirty);

    expect(clean).toContain("<p>Hello</p>");
    expect(clean).not.toContain("script");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("javascript:");
  });

  it("keeps blog formatting but drops embeds and style blocks", () => {
    const clean = sanitizeBlogHtml(
      '<article><h2>T</h2><p>Text</p><iframe src="https://evil"></iframe><style>p{}</style></article>',
    );

    expect(clean).toContain("<article>");
    expect(clean).toContain("<h2>T</h2>");
    expect(clean).not.toContain("iframe");
    expect(clean).not.toContain("<style");
  });

  it("returns an empty string for missing HTML and extracts readable text", () => {
    expect(sanitizeEmailHtml(null)).toBe("");
    expect(sanitizeEmailHtml(undefined)).toBe("");
    expect(textFromHtml("<p>Hello <b>world</b></p>")).toBe("Hello world");
    expect(textFromHtml(null)).toBe("");
  });

  it("escapes untrusted text for templates", () => {
    expect(escapeHtml('<b>"a"&</b>')).toBe("&lt;b&gt;&quot;a&quot;&amp;&lt;/b&gt;");
  });
});

describe("lead classification", () => {
  it("classifies quotes, RFQs, prices and part numbers as leads", () => {
    expect(classifyEmail("Quote request", "Please send pricing")).toBe("LEAD");
    expect(classifyEmail("RFQ", "Two units")).toBe("LEAD");
    expect(classifyEmail("Question", "What is the price?")).toBe("LEAD");
    expect(classifyEmail("Request for MS24694-S10", "Thank you")).toBe("LEAD");
  });

  it("classifies general questions as enquiries", () => {
    expect(classifyEmail("Opening hours", "When are you open?")).toBe("ENQUIRY");
    expect(classifyEmail("Partnership", "We would like to introduce ourselves.")).toBe("ENQUIRY");
  });
});

describe("email address shape", () => {
  it("distinguishes email addresses from phone-only contacts", () => {
    expect(isEmailAddress("lead@example.com")).toBe(true);
    expect(isEmailAddress("  Sales@Example.com ")).toBe(true);
    expect(isEmailAddress("+1 (555) 010-2000")).toBe(false);
    expect(isEmailAddress("not-an-email")).toBe(false);
    expect(isEmailAddress(null)).toBe(false);
    expect(isEmailAddress("")).toBe(false);
  });
});

describe("address parsing", () => {
  it("splits a display name from the address", () => {
    expect(splitFromAddress('"Jane Doe" <Jane@Example.com>')).toEqual({
      name: "Jane Doe",
      address: "jane@example.com",
    });
    expect(splitFromAddress("jane@example.com")).toEqual({
      name: null,
      address: "jane@example.com",
    });
  });
});
