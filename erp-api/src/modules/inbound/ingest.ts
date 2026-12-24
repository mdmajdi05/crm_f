import { ALLOWED_MIME, MB, storeBuffer } from "@/lib/cloudinary";
import { prisma } from "@/lib/db";
import { ApiError } from "@/lib/handler";
import { downloadInboundAttachmentBytes, fetchInboundEmail } from "@/lib/mailer";
import {
  classifyEmail,
  normalizeEmailAddress,
  sanitizeEmailHtml,
  splitFromAddress,
  textFromHtml,
} from "@/lib/sanitize";

export interface IngestResult {
  status: "created" | "duplicate" | "skipped";
  emailId?: string;
  attachments?: number;
}

const MAX_ATTACHMENT_BYTES = 10 * MB;

function recipientCandidates(email: { receivedFor: string[] | null; to: string[] }): string[] {
  const raw = email.receivedFor && email.receivedFor.length > 0 ? email.receivedFor : email.to;
  return raw
    .map((value) => splitFromAddress(value).address)
    .filter(Boolean)
    .map((value) => normalizeEmailAddress(value));
}

/**
 * Ingests one received email. Webhooks carry metadata only, so the body and
 * attachments are fetched from Resend. Safe to call repeatedly: the email is
 * upserted on `resendEmailId` and attachments are matched by name and size.
 */
export async function ingestInboundEmail(resendEmailId: string): Promise<IngestResult> {
  const inbound = await fetchInboundEmail(resendEmailId);
  const recipients = recipientCandidates(inbound);

  const mailbox = recipients.length
    ? await prisma.mailbox.findFirst({
        where: { address: { in: recipients } },
        select: {
          websiteId: true,
          address: true,
          department: true,
          website: { select: { isActive: true } },
        },
      })
    : null;

  if (!mailbox) {
    console.warn("[inbound] no mailbox for recipients", recipients.join(", "));
    return { status: "skipped" };
  }
  if (!mailbox.website.isActive) {
    console.warn("[inbound] website is inactive", mailbox.websiteId);
    return { status: "skipped" };
  }

  const from = splitFromAddress(inbound.from);
  const subject = inbound.subject?.trim() || "(no subject)";
  const textBody = inbound.text ?? textFromHtml(inbound.html ?? "");
  const htmlBody = inbound.html ? sanitizeEmailHtml(inbound.html) : null;
  const category = classifyEmail(subject, textBody);
  const receivedAt = new Date(inbound.createdAt);

  const existing = await prisma.email.findUnique({
    where: { resendEmailId },
    select: { id: true },
  });

  let emailId: string;
  let status: "created" | "duplicate";

  if (existing) {
    emailId = existing.id;
    status = "duplicate";
  } else {
    try {
      const created = await prisma.email.create({
        data: {
          websiteId: mailbox.websiteId,
          source: "INBOUND",
          resendEmailId,
          messageId: inbound.messageId,
          fromAddress: from.address,
          fromName: from.name,
          toAddress: mailbox.address,
          subject,
          textBody,
          htmlBody,
          category,
          department: mailbox.department,
          label: "UNREVIEWED",
          leadStatus: category === "LEAD" ? "NEW" : null,
          receivedAt: Number.isNaN(receivedAt.getTime()) ? new Date() : receivedAt,
        },
        select: { id: true },
      });
      emailId = created.id;
      status = "created";
    } catch (error) {
      // A concurrent delivery of the same email wins the unique constraint.
      const raced = await prisma.email.findUnique({
        where: { resendEmailId },
        select: { id: true },
      });
      if (!raced) throw error;
      emailId = raced.id;
      status = "duplicate";
    }
  }

  const existingAttachments = await prisma.emailAttachment.findMany({
    where: { emailId },
    select: { fileName: true, size: true },
  });
  const seen = new Set(existingAttachments.map((item) => `${item.fileName}:${item.size}`));

  let stored = 0;
  let failed = 0;

  for (const attachment of inbound.attachments) {
    const fileName = attachment.filename ?? "attachment";

    if (attachment.size && attachment.size > MAX_ATTACHMENT_BYTES) {
      console.warn("[inbound] attachment too large, skipped", { emailId, fileName });
      continue;
    }
    if (
      attachment.contentType &&
      !(ALLOWED_MIME as readonly string[]).includes(attachment.contentType)
    ) {
      console.warn("[inbound] attachment type not allowed, skipped", {
        emailId,
        fileName,
        contentType: attachment.contentType,
      });
      continue;
    }
    if (seen.has(`${fileName}:${attachment.size ?? 0}`)) continue;

    try {
      const download = await downloadInboundAttachmentBytes(resendEmailId, attachment.id);
      const file = await storeBuffer(download.buffer, "attachments", { fileName });

      await prisma.emailAttachment.create({
        data: {
          emailId,
          fileName,
          mimeType: file.mime,
          size: file.size,
          publicId: file.publicId,
        },
      });
      seen.add(`${fileName}:${file.size}`);
      stored += 1;
    } catch (error) {
      failed += 1;
      console.error("[inbound] attachment ingest failed", { emailId, fileName, error });
    }
  }

  if (failed > 0) {
    // Non-2xx makes Resend retry; the next run only fills the missing attachments.
    throw new ApiError(502, "ATTACHMENT_INGEST_FAILED", [{ failed }]);
  }

  return { status, emailId, attachments: stored };
}
