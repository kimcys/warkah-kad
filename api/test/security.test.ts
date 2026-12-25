import { env } from "cloudflare:test";
import { expect, it } from "vitest";
import { harness, uniq } from "./helpers";

it("requires a second factor after promotion and enforces inactivity", async () => {
  const h = harness();
  const email = uniq() + "@example.com";
  const old = await h.signIn(email);
  const user = await env.DB.prepare("UPDATE users SET role = 'admin' WHERE email = ? RETURNING id").bind(email).first<{id: string}>();
  expect((await h.call("GET", "/api/auth/me", undefined, old)).status).toBe(401);
  // RFC 6238 appendix B, 59 seconds, last six digits.
  h.clock.now = 59000;
  await env.DB.prepare("DELETE FROM otp_codes WHERE email = ?").bind(email).run();
  await h.call("POST", "/api/auth/otp/request", { email });
  const code = h.sent.at(-1)!.text.match(/\d{6}/)![0];
  const verify = (authenticator?: string) => h.app.request("https://local.test/api/auth/otp/verify", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, code, authenticator })
  }, { ...env, ADMIN_TOTP_KEYS: JSON.stringify({ [user!.id]: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ" }) });
  expect((await verify()).status).toBe(401);
  expect((await verify("123456")).status).toBe(401);
  const login = await verify("287082");
  expect(login.status).toBe(200);
  const cookie = login.headers.get("set-cookie")!.split(";")[0];
  expect((await h.call("GET", "/api/auth/me", undefined, cookie)).status).toBe(200);
  h.clock.now += 901000;
  expect((await h.call("GET", "/api/auth/me", undefined, cookie)).status).toBe(401);
});

it("shows only personal session metadata and revokes all sessions", async () => {
  const h = harness(), email = uniq() + "@example.com";
  const first = await h.signIn(email);
  h.clock.now += 61000;
  const second = await h.signIn(email);
  expect(h.sent.at(-1)?.subject).toContain("New sign-in");
  const data = await h.json(await h.call("GET", "/api/auth/security", undefined, first));
  expect(data.sessions).toHaveLength(2);
  expect(data.events.some((e: any) => e.action === "POST /api/auth/otp/verify")).toBe(true);
  expect(JSON.stringify(data)).not.toContain(email);
  expect((await h.call("POST", "/api/auth/logout-all", {}, first)).status).toBe(200);
  for (const cookie of [first, second]) expect((await h.call("GET", "/api/auth/me", undefined, cookie)).status).toBe(401);
});

it("only lets the account revoke one of its own other sessions", async () => {
  const h = harness(), email = uniq() + "@example.com";
  const old = await h.signIn(email);
  h.clock.now += 61000;
  const current = await h.signIn(email);
  const other = await h.signIn(uniq() + "@example.com");
  const { sessions } = await h.json(await h.call("GET", "/api/auth/security", undefined, current));
  expect(JSON.stringify(sessions)).not.toContain("id_hash");
  const url = "/api/auth/sessions/" + sessions.find((s: any) => !s.is_current).public_id;
  expect((await h.call("DELETE", url, undefined, other)).status).toBe(404);
  expect((await h.call("DELETE", url, undefined, current)).status).toBe(200);
  expect((await h.call("GET", "/api/auth/me", undefined, old)).status).toBe(401);
  expect((await h.call("GET", "/api/auth/me", undefined, current)).status).toBe(200);
});

it("sends HSTS and the Permissions-Policy on the API and on pages the Worker serves", async () => {
  const h = harness();
  for (const res of [await h.call("GET", "/api/health"), await h.call("GET", "/api/auth/me"), await h.call("GET", `/p/${"0".repeat(32)}/`)]) {
    expect(res.headers.get("strict-transport-security")).toBe("max-age=31536000");
    expect(res.headers.get("permissions-policy")).toBe("camera=(), microphone=(), geolocation=()");
  }
});
