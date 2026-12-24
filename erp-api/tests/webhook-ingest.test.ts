import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  state: {
    existing: null as { id: string } | null,
    attachments: [] as { fileName: string; size: number }[],
    created: null as Record<string, unknown> | null,
    inbound: null as Record<string, unknown> | null,
  },
  emailFindUnique: vi.fn(),
  emailCreate: vi.fn(),
  attachmentFindMany: vi.fn(),
  attachmentCreate: vi.fn(),
  mailboxFindFirst: vi.fn(),
  fetchInboundEmail: vi.fn(),
  downloadAttachment: vi.fn(),
}));

vi.mock("@/lib/db", () => ({
  prisma: {
    email: { findUnique: h.emailFindUnique, create: h.emailCreate },
    emailAttachment: { findMany: h.attachmentFindMany, create: h.attachmentCreate },
    mailbox: { findFirst: h.mailboxFindFirst },
  },
}));

vi.mock("@/lib/mailer", () => ({
  fetchInboundEmail: h.fetchInboundEmail,
  downloadInboundAttachmentBytes: h.downloadAttachment,
}));

function inbound(overrides: Record<string, unknown> = {}) {
  return {
    id: "re-mail-1",
    from: "Jane Doe <Jane@Example.com>",
    to: ["Sales@Example.com"],
    receivedFor: null,
    subject: "RFQ for MS24694-S10",
    text: "Please quote 10 units.",
    html: '<p onclick="x()">Please quote 10 units.</p><script>alert(1)</script>',
    messageId: "<msg@example.com>",
    createdAt: "2026-01-01T10:00:00.000Z",
    attachments: [],
    ...overrides,
  };
}

describe("inbound email ingest", () => {
  beforeEach(() => {
    h.state.existing = null;
    h.state.attachments = [];
    h.state.created = null;
    h.state.inbound = inbound();

    h.mailboxFindFirst.mockImplementation(async () => ({
      websiteId: "w1",
      address: "sales@example.com",
      department: "SALES",
      website: { isActive: true },
    }));
    h.fetchInboundEmail.mockImplementation(async () => h.state.inbound);
    h.emailFindUnique.mockImplementation(async () => h.state.existing);
    h.emailCreate.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => {
      h.state.created = data;
      return { id: "email-1" };
    });
    h.attachmentFindMany.mockImplementation(async () => h.state.attachments);
    h.attachmentCreate.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => data,
    );
    h.downloadAttachment.mockReset();
  });

  it("creates a sanitised lead with the mailbox's website and department", async () => {
    const { ingestInboundEmail } = await import("@/modules/inbound/ingest");
    const result = await ingestInboundEmail("re-mail-1");

    expect(result.status).toBe("created");
    expect(result.emailId).toBe("email-1");
    expect(h.state.created).toMatchObject({
      websiteId: "w1",
      source: "INBOUND",
      resendEmailId: "re-mail-1",
      fromAddress: "jane@example.com",
      fromName: "Jane Doe",
      toAddress: "sales@example.com",
      department: "SALES",
      category: "LEAD",
      leadStatus: "NEW",
      label: "UNREVIEWED",
    });
    expect(String(h.state.created?.htmlBody)).not.toContain("script");
    expect(String(h.state.created?.htmlBody)).not.toContain("onclick");
  });

  it("upserts on resendEmailId so repeated deliveries create no duplicates", async () => {
    h.state.existing = { id: "email-1" };

    const { ingestInboundEmail } = await import("@/modules/inbound/ingest");
    const result = await ingestInboundEmail("re-mail-1");

    expect(result.status).toBe("duplicate");
    expect(h.emailCreate).not.toHaveBeenCalled();
  });

  it("skips mail for an address with no mailbox", async () => {
    h.mailboxFindFirst.mockImplementation(async () => null);

    const { ingestInboundEmail } = await import("@/modules/inbound/ingest");
    const result = await ingestInboundEmail("re-mail-1");

    expect(result.status).toBe("skipped");
    expect(h.emailCreate).not.toHaveBeenCalled();
  });

  it("does not download an attachment that is already stored", async () => {
    h.state.existing = { id: "email-1" };
    h.state.attachments = [{ fileName: "quote.pdf", size: 123 }];
    h.state.inbound = inbound({
      attachments: [{ id: "a1", filename: "quote.pdf", contentType: "application/pdf", size: 123 }],
    });

    const { ingestInboundEmail } = await import("@/modules/inbound/ingest");
    const result = await ingestInboundEmail("re-mail-1");

    expect(result).toMatchObject({ status: "duplicate", attachments: 0 });
    expect(h.downloadAttachment).not.toHaveBeenCalled();
    expect(h.attachmentCreate).not.toHaveBeenCalled();
  });

  it("skips attachments with a disallowed type", async () => {
    h.state.existing = { id: "email-1" };
    h.state.inbound = inbound({
      attachments: [
        { id: "a1", filename: "payload.exe", contentType: "application/x-msdownload", size: 10 },
      ],
    });

    const { ingestInboundEmail } = await import("@/modules/inbound/ingest");
    const result = await ingestInboundEmail("re-mail-1");

    expect(result).toMatchObject({ status: "duplicate", attachments: 0 });
    expect(h.downloadAttachment).not.toHaveBeenCalled();
  });
});
