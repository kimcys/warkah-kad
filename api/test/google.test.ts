import { env } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/index";
import type { EmailMessage } from "../src/lib/email";
import { safeNext, verifiedGoogleEmail, withGoogleError } from "../src/lib/google";
import { uniq } from "./helpers";

const CLIENT_ID = "test-client.apps.googleusercontent.com";
const NOW = 1_800_000_000_000;
const googleEnv = { ...env, GOOGLE_CLIENT_ID: CLIENT_ID, GOOGLE_CLIENT_SECRET: "test-secret" };
let seq = 0;

const b64url = (v: unknown) => btoa(JSON.stringify(v)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const idToken = (claims: Record<string, unknown>) => `${b64url({ alg: "RS256" })}.${b64url(claims)}.sig`;
const claimsFor = (email: string, nonce: string, extra: Record<string, unknown> = {}) =>
  ({ iss: "https://accounts.google.com", aud: CLIENT_ID, exp: NOW / 1000 + 600, nonce, email, email_verified: true, ...extra });

function setup(bindings: Cloudflare.Env = googleEnv) {
  seq++;
  const sent: EmailMessage[] = [];
  const app = createApp({ email: () => ({ send: async (m) => (sent.push(m), { id: `g-${sent.length}` }) }), now: () => NOW });
  const ip = `10.250.${Math.floor(seq / 250) % 250}.${seq % 250}`;
  const get = (path: string, cookie?: string) =>
    app.request(`https://kad.test${path}`, { headers: { "cf-connecting-ip": ip, ...(cookie ? { Cookie: cookie } : {}) } }, bindings);
  const cookieOf = (res: Response, name: string) => res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`))?.split(";")[0];

  /** Starts a Google sign-in and returns the saved cookie and the state and nonce sent to Google. */
  async function start(next = "/app/cards") {
    const res = await get(`/api/auth/google/start?next=${encodeURIComponent(next)}`);
    const to = new URL(res.headers.get("location")!);
    return { res, to, cookie: cookieOf(res, "__Host-google")!, state: to.searchParams.get("state")!, nonce: to.searchParams.get("nonce")! };
  }
  /** Google answering the token request with this ID token. */
  const google = (token: unknown, status = 200) =>
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json(status === 200 ? { id_token: token } : { error: "invalid_grant" }, { status }));

  return { app, get, start, google, cookieOf, sent };
}

afterEach(() => vi.restoreAllMocks());

describe("Continue with Google", () => {
  it("is offered only when the Google client is configured", async () => {
    expect(await (await setup(env).get("/api/auth/options")).json()).toEqual({ google: false });
    expect(await (await setup().get("/api/auth/options")).json()).toEqual({ google: true });
    const off = await setup(env).get("/api/auth/google/start?next=/app/cards");
    expect(off.headers.get("location")).toBe("/app/cards?google=unavailable");
  });

  it("sends the browser to Google with state, nonce and a PKCE challenge, remembered in a short-lived host cookie", async () => {
    const { res, to, cookie } = await setup().start("/app/cards/new?theme=batik-blue-tile");
    expect(res.status).toBe(302);
    expect(to.origin + to.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(to.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(to.searchParams.get("redirect_uri")).toBe(`${env.PUBLIC_ORIGIN}/api/auth/google/callback`);
    expect(to.searchParams.get("scope")).toBe("openid email profile");
    expect(to.searchParams.get("code_challenge_method")).toBe("S256");
    expect(to.searchParams.get("code_challenge")).toMatch(/^[\w-]{43}$/);
    const header = res.headers.getSetCookie().find((c) => c.startsWith("__Host-google="))!;
    expect(header).toMatch(/HttpOnly/i);
    expect(header).toMatch(/Secure/i);
    expect(header).toMatch(/SameSite=Lax/i);
    expect(header).toMatch(/Max-Age=600/);
    expect(cookie).toBeTruthy();
  });

  it("signs a verified Google account in and returns to the page it came from", async () => {
    const t = setup();
    const email = `g-${uniq()}@gmail.com`;
    const { cookie, state, nonce } = await t.start("/app/cards/new?theme=batik-blue-tile");
    const token = t.google(idToken(claimsFor(email.toUpperCase(), nonce)));
    const res = await t.get(`/api/auth/google/callback?state=${state}&code=abc`, cookie);
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/app/cards/new?theme=batik-blue-tile");
    const body = token.mock.calls[0][1]!.body as URLSearchParams;
    expect(token.mock.calls[0][0]).toBe("https://oauth2.googleapis.com/token");
    expect(body.get("code")).toBe("abc");
    expect(body.get("code_verifier")).toMatch(/^[\w-]{43}$/);
    expect(body.get("client_secret")).toBe("test-secret");
    const session = t.cookieOf(res, "__Host-session")!;
    const me = await (await t.get("/api/auth/me", session)).json() as any;
    expect(me.user.email).toBe(email);
    // the Google cookie is single-use
    expect(res.headers.getSetCookie().some((c) => c.startsWith("__Host-google=;") || /__Host-google=.*Max-Age=0/.test(c))).toBe(true);
    expect(t.sent).toHaveLength(0); // a brand-new account gets no "new sign-in" email
  });

  it("uses the same account as an emailed code, tells a returning user and records the sign-in", async () => {
    const t = setup();
    const email = `same-${uniq()}@gmail.com`;
    await env.DB.prepare("INSERT INTO users (id, email, created_at) VALUES (?, ?, ?)").bind(crypto.randomUUID(), email, NOW).run();
    const { cookie, state, nonce } = await t.start();
    t.google(idToken(claimsFor(email, nonce)));
    const res = await t.get(`/api/auth/google/callback?state=${state}&code=abc`, cookie);
    const session = t.cookieOf(res, "__Host-session")!;
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM users WHERE email = ?").bind(email).first<{ n: number }>())!.n).toBe(1);
    expect(t.sent.map((m) => m.subject)).toEqual(["Warkah Kad · Log masuk baharu / New sign-in"]);
    const security = await (await t.get("/api/auth/security", session)).json() as any;
    expect(security.events.map((e: any) => e.action)).toContain("GET /api/auth/google/callback");
  });

  it("refuses a forged or replayed return without asking Google", async () => {
    const t = setup();
    const { cookie, nonce } = await t.start();
    const token = t.google(idToken(claimsFor(`x-${uniq()}@gmail.com`, nonce)));
    for (const res of [
      await t.get(`/api/auth/google/callback?state=wrong&code=abc`, cookie),
      await t.get(`/api/auth/google/callback?state=anything&code=abc`)
    ]) {
      expect(res.headers.get("location")).toMatch(/^\/app(\/cards)?\?google=failed$/); // without the cookie the page to return to is unknown
      expect(t.cookieOf(res, "__Host-session")).toBeUndefined();
    }
    expect(token).not.toHaveBeenCalled();
  });

  it("refuses tokens for another app, another sign-in, unverified or expired accounts", async () => {
    for (const bad of [{ aud: "someone-else" }, { nonce: "other" }, { email_verified: false }, { exp: NOW / 1000 - 1 }, { iss: "https://evil.example" }]) {
      const t = setup();
      const { cookie, state, nonce } = await t.start();
      t.google(idToken(claimsFor(`bad-${uniq()}@gmail.com`, nonce, bad)));
      const res = await t.get(`/api/auth/google/callback?state=${state}&code=abc`, cookie);
      expect(res.headers.get("location")).toBe("/app/cards?google=failed");
      expect(t.cookieOf(res, "__Host-session")).toBeUndefined();
    }
  });

  it("explains a cancelled sign-in and a failed token exchange", async () => {
    const t = setup();
    const first = await t.start();
    const cancelled = await t.get(`/api/auth/google/callback?error=access_denied&state=${first.state}`, first.cookie);
    expect(cancelled.headers.get("location")).toBe("/app/cards?google=cancelled");
    const second = await t.start();
    t.google(null, 400);
    const failed = await t.get(`/api/auth/google/callback?state=${second.state}&code=abc`, second.cookie);
    expect(failed.headers.get("location")).toBe("/app/cards?google=failed");
  });

  it("sends staff to the emailed code and authenticator instead", async () => {
    const t = setup();
    const email = `staff-${uniq()}@warkah.test`;
    await env.DB.prepare("INSERT INTO users (id, email, created_at, role) VALUES (?, ?, ?, 'admin')").bind(crypto.randomUUID(), email, NOW).run();
    const { cookie, state, nonce } = await t.start("/app/admin");
    t.google(idToken(claimsFor(email, nonce)));
    const res = await t.get(`/api/auth/google/callback?state=${state}&code=abc`, cookie);
    expect(res.headers.get("location")).toBe("/app/admin?google=staff");
    expect(t.cookieOf(res, "__Host-session")).toBeUndefined();
  });
});

describe("Google sign-in helpers", () => {
  it("only returns to paths on this site", () => {
    expect(safeNext("/app/cards?x=1", "/app")).toBe("/app/cards?x=1");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "app", "", null, "/a\nb"]) expect(safeNext(bad, "/app")).toBe("/app");
    expect(withGoogleError("/app/cards?theme=a#top", "failed")).toBe("/app/cards?theme=a&google=failed#top");
  });
  it("reads string audiences and the 'true' string of email_verified", () => {
    const claims = { ...claimsFor("a@b.co", "n"), aud: [CLIENT_ID, "other"], email_verified: "true" };
    expect(verifiedGoogleEmail(idToken(claims), CLIENT_ID, "n", NOW)).toBe("a@b.co");
    expect(verifiedGoogleEmail("not-a-jwt", CLIENT_ID, "n", NOW)).toBeNull();
  });
});
