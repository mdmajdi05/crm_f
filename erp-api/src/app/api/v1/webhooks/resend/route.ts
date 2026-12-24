import { ApiError, json, route } from "@/lib/handler";
import { verifyWebhook } from "@/lib/mailer";
import { ingestInboundEmail } from "@/modules/inbound/ingest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = route(
  async (req) => {
    // The raw body is required for signature verification.
    const payload = await req.text();

    const event = verifyWebhook(payload, {
      id: req.headers.get("svix-id") ?? "",
      timestamp: req.headers.get("svix-timestamp") ?? "",
      signature: req.headers.get("svix-signature") ?? "",
    });

    if (!event) throw new ApiError(401, "INVALID_SIGNATURE");

    if (event.type === "email.received") {
      const emailId = event.data?.email_id;
      if (typeof emailId !== "string" || !emailId) {
        throw new ApiError(400, "BAD_WEBHOOK");
      }
      await ingestInboundEmail(emailId);
    }

    return json({ ok: true });
  },
  { csrf: false },
);
