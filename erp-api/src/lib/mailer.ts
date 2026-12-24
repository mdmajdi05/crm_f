import { Resend } from "resend";
import { getEnv } from "./env";
import { ApiError } from "./handler";

let client: Resend | undefined;

export function resend(): Resend {
  client ??= new Resend(getEnv().RESEND_API_KEY);
  return client;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
  from?: string;
}

export async function sendEmail(message: MailMessage): Promise<string | undefined> {
  const { AUTH_FROM_EMAIL } = getEnv();
  const { data, error } = await resend().emails.send({
    from: message.from ?? AUTH_FROM_EMAIL,
    to: message.to,
    subject: message.subject,
    text: message.text,
    ...(message.html ? { html: message.html } : {}),
  });

  if (error) {
    console.error("[mailer] send failed", error);
    throw new ApiError(502, "EMAIL_SEND_FAILED");
  }

  return data?.id;
}

export async function sendOtpEmail(
  to: string,
  code: string,
  purpose: "VERIFY_EMAIL" | "RESET_PASSWORD",
): Promise<void> {
  const intro =
    purpose === "VERIFY_EMAIL"
      ? "Use this code to verify your email address."
      : "Use this code to reset your password.";

  await sendEmail({
    to,
    subject: purpose === "VERIFY_EMAIL" ? "Your verification code" : "Your password reset code",
    text: `${intro}\n\nYour code is ${code}. It expires in 10 minutes.\n\nIf you did not request this, ignore this email.`,
    html: `<div style="font-family:system-ui,sans-serif;line-height:1.5">
      <p>${intro}</p>
      <p style="font-size:28px;letter-spacing:6px;font-weight:600">${code}</p>
      <p>It expires in 10 minutes. If you did not request this, ignore this email.</p>
    </div>`,
  });
}

export interface InboundAttachmentMeta {
  id: string;
  filename: string | null;
  contentType?: string | null;
  size?: number | null;
}

export interface InboundEmail {
  id: string;
  from: string;
  to: string[];
  receivedFor: string[] | null;
  subject: string;
  text: string | null;
  html: string | null;
  messageId: string | null;
  createdAt: string;
  attachments: InboundAttachmentMeta[];
}

export async function fetchInboundEmail(id: string): Promise<InboundEmail> {
  const { data, error } = await resend().emails.receiving.get(id);

  if (error || !data) {
    console.error("[mailer] inbound fetch failed", error);
    throw new ApiError(502, "EMAIL_FETCH_FAILED");
  }

  return {
    id: data.id,
    from: data.from,
    to: data.to,
    receivedFor: data.received_for,
    subject: data.subject,
    text: data.text,
    html: data.html,
    messageId: data.message_id,
    createdAt: data.created_at,
    attachments: (data.attachments ?? []).map((attachment) => ({
      id: attachment.id,
      filename: attachment.filename,
      contentType: attachment.content_type,
      size: attachment.size,
    })),
  };
}

export interface VerifiedWebhook {
  type: string;
  data: { email_id?: string; [key: string]: unknown };
}

export function verifyWebhook(
  payload: string,
  headers: { id: string; timestamp: string; signature: string },
): VerifiedWebhook | null {
  try {
    const event = resend().webhooks.verify({
      payload,
      headers,
      webhookSecret: getEnv().RESEND_WEBHOOK_SECRET,
    });
    return event as unknown as VerifiedWebhook;
  } catch {
    return null;
  }
}

export async function downloadInboundAttachment(
  emailId: string,
  attachmentId: string,
): Promise<{ url: string; filename: string; contentType: string; expiresAt: string }> {
  const { data, error } = await resend().emails.receiving.attachments.get({
    emailId,
    id: attachmentId,
  });

  if (error || !data) {
    console.error("[mailer] attachment download failed", error);
    throw new ApiError(502, "ATTACHMENT_FETCH_FAILED");
  }

  return {
    url: data.download_url,
    filename: data.filename ?? "attachment",
    contentType: data.content_type,
    expiresAt: data.expires_at,
  };
}

export async function downloadInboundAttachmentBytes(
  emailId: string,
  attachmentId: string,
): Promise<{ buffer: Buffer; filename: string; contentType: string }> {
  const attachment = await downloadInboundAttachment(emailId, attachmentId);
  const response = await fetch(attachment.url);
  if (!response.ok) throw new ApiError(502, "ATTACHMENT_FETCH_FAILED");
  const buffer = Buffer.from(await response.arrayBuffer());
  return { buffer, filename: attachment.filename, contentType: attachment.contentType };
}
