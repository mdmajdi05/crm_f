import sanitizeHtml from "sanitize-html";

const SAFE_SCHEMES = ["http", "https", "mailto", "tel"];

const EMAIL_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "a",
    "b",
    "blockquote",
    "br",
    "caption",
    "code",
    "div",
    "em",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "hr",
    "i",
    "img",
    "li",
    "ol",
    "p",
    "pre",
    "small",
    "span",
    "strong",
    "sub",
    "sup",
    "table",
    "tbody",
    "td",
    "tfoot",
    "th",
    "thead",
    "tr",
    "u",
    "ul",
  ],
  allowedAttributes: {
    a: ["href", "name", "title"],
    img: ["src", "alt", "width", "height"],
    td: ["colspan", "rowspan"],
    th: ["colspan", "rowspan"],
    "*": ["dir", "lang"],
  },
  allowedSchemes: SAFE_SCHEMES,
  allowedSchemesAppliedToAttributes: ["href", "src"],
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
};

const BLOG_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    ...(Array.isArray(EMAIL_OPTIONS.allowedTags) ? EMAIL_OPTIONS.allowedTags : []),
    "article",
    "aside",
    "figcaption",
    "figure",
    "footer",
    "header",
    "section",
  ],
  allowedAttributes: {
    ...EMAIL_OPTIONS.allowedAttributes,
    code: ["class"],
    pre: ["class"],
  },
  allowedSchemes: SAFE_SCHEMES,
  allowedSchemesAppliedToAttributes: ["href", "src"],
  allowProtocolRelative: false,
};

export function sanitizeEmailHtml(html: string | null | undefined): string {
  if (!html) return "";
  return sanitizeHtml(html, EMAIL_OPTIONS);
}

export function sanitizeBlogHtml(html: string): string {
  return sanitizeHtml(html, BLOG_OPTIONS);
}

export function textFromHtml(html: string | null | undefined): string {
  if (!html) return "";
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).replace(/\s+/g, " ").trim();
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const LEAD_KEYWORDS = [/\bquote\b/i, /\brfq\b/i, /\bprice\b/i, /\bpricing\b/i, /\bdiscount\b/i];

const PART_NUMBER_PATTERN = /\b(?=[A-Z0-9-]*\d)(?=[A-Z0-9-]*[A-Z])[A-Z0-9]+(?:-[A-Z0-9]+){1,}\b/;

/**
 * Keyword classification from the brief: a quote, RFQ, price or part number
 * makes an email a LEAD; anything else is an ENQUIRY. Humans can correct it.
 */
export function classifyEmail(subject: string, body: string): "LEAD" | "ENQUIRY" {
  const haystack = `${subject}\n${body}`;
  if (LEAD_KEYWORDS.some((pattern) => pattern.test(haystack))) return "LEAD";
  if (PART_NUMBER_PATTERN.test(subject) || PART_NUMBER_PATTERN.test(body)) return "LEAD";
  return "ENQUIRY";
}

export function normalizeEmailAddress(value: string): string {
  return value.trim().toLowerCase();
}

/** Cheap shape check for addresses typed or captured manually (not RFC-complete). */
export function isEmailAddress(value: string | null | undefined): boolean {
  return Boolean(value && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()));
}

export function splitFromAddress(value: string): { name: string | null; address: string } {
  const match = value.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/);
  if (match) {
    const name = match[1]?.trim() || null;
    return { name, address: normalizeEmailAddress(match[2] ?? "") };
  }
  return { name: null, address: normalizeEmailAddress(value) };
}
