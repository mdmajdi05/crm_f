import { describe, expect, it } from "vitest";
import { verifyWebhook } from "@/lib/mailer";

describe("Resend webhook verification", () => {
  it("rejects missing signature headers", () => {
    expect(
      verifyWebhook('{"type":"email.received"}', { id: "", timestamp: "", signature: "" }),
    ).toBeNull();
  });

  it("rejects a forged signature", () => {
    expect(
      verifyWebhook('{"type":"email.received","data":{"email_id":"x"}}', {
        id: "msg_1",
        timestamp: String(Math.floor(Date.now() / 1000)),
        signature: "v1,forged",
      }),
    ).toBeNull();
  });
});
