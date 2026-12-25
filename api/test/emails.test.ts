import { env } from "cloudflare:test";
import { expect, it, vi } from "vitest";
import { senderFromEnv } from "../src/lib/email";
import { otpEmail, removalNotice, signInAlert } from "../src/lib/emails";

it("brands the sender and both sign-in messages as Kad, preserving the configured mailbox", async () => {
  const fetch = vi.fn(async () => Response.json({ id: "mock-email" }));
  vi.stubGlobal("fetch", fetch);
  try {
    const sender = senderFromEnv({ ...env, RESEND_API_KEY: "test", EMAIL_FROM: "Warkah Kenang <sender@example.com>", EMAIL_REPLY_TO: "help@example.com" });
    for (const email of [otpEmail("012345", 10), signInAlert(1800000000000), removalNotice({ names: "Dina & <Farid>", removeAt: 1800000000000, link: "https://kad.warkah.com.my/app/cards/x/guests", website: true })]) {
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

it("tells the owner when the card goes and what to save, with what they typed escaped", () => {
  const m = removalNotice({ names: "Dina & <b>Farid</b>\n", removeAt: Date.UTC(2027, 6, 14, 16), link: "https://kad.warkah.com.my/app/cards/x/guests", website: true });
  expect(m.subject).not.toMatch(/\n/);
  expect(m.text).toContain("15 Julai 2027");
  expect(m.text).toContain("15 July 2027");
  expect(m.text).toContain("CSV");
  expect(m.html).not.toContain("<b>Farid</b>");
  expect(m.html).toContain("https://kad.warkah.com.my/app/cards/x/guests");
  const file = removalNotice({ names: "", removeAt: Date.UTC(2027, 6, 14, 16), link: "https://kad.warkah.com.my/app/cards/x", website: false });
  expect(file.text).toContain("Muat turun fail anda");
  expect(file.text).not.toContain("CSV");
});
