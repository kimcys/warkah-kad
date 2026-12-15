import { env } from "cloudflare:test";
import { expect, it, vi } from "vitest";
import { senderFromEnv } from "../src/lib/email";
import { otpEmail, signInAlert } from "../src/lib/emails";

it("brands the sender and both sign-in messages as Kad, preserving the configured mailbox", async () => {
  const fetch = vi.fn(async () => Response.json({ id: "mock-email" }));
  vi.stubGlobal("fetch", fetch);
  try {
    const sender = senderFromEnv({ ...env, RESEND_API_KEY: "test", EMAIL_FROM: "Warkah Kenang <sender@example.com>", EMAIL_REPLY_TO: "help@example.com" });
    for (const email of [otpEmail("012345", 10), signInAlert(1800000000000)]) {
      await sender.send({ to: "user@example.com", ...email });
      const [, init] = fetch.mock.lastCall as unknown as [string, RequestInit];
      const payload = JSON.parse(String(init.body));
      expect(payload.from).toBe("Warkah Kad <sender@example.com>");
      expect(payload.reply_to).toBe("Warkah Kad <help@example.com>");
      expect(JSON.stringify(payload)).not.toMatch(/kenang/i);
      expect(payload.subject).toContain("Warkah Kad");
      expect(payload.text).toContain("Warkah Kad");
      expect(payload.html).toContain("https://kad.warkah.com.my/brand/email-seal.png");
      expect(payload.html).toContain("Pasukan Warkah Kad");
    }
  } finally {
    vi.unstubAllGlobals();
  }
});
