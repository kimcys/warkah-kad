import { ADMIN_IDLE, ADMIN_MAX, adminStep } from "../lib/security";
import { Hono, type Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { randomCode, randomToken, safeEqual, sha256Hex } from "../lib/crypto";
import type { EmailSender } from "../lib/email";
import { otpEmail, signInAlert } from "../lib/emails";
import {
  GOOGLE_AUTH_URL, GOOGLE_COOKIE, GOOGLE_MINUTES, GOOGLE_TOKEN_URL, googleEnabled, googleRedirectUri, pkceChallenge, readGoogleState, safeNext,
  verifiedGoogleEmail, withGoogleError
} from "../lib/google";
import { allow } from "../lib/ratelimit";
import {
  SESSION_DAYS,
  clearSessionCookie,
  findSessionUser,
  readSessionToken,
  requireUser,
  setSessionCookie,
  type AppEnv,
  type SessionUser
} from "../lib/session";

const OTP_MINUTES = 10;
const OTP_MAX_ATTEMPTS = 5;
const RESEND_GAP_MS = 60_000;
const HOUR = 3_600_000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Where a Google sign-in returns when it was not given a page to come back to. */
const HOME = "/app";

export function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
}

const clientIp = (req: Request) => req.headers.get("cf-connecting-ip") ?? "unknown";
const otpHash = (env: Cloudflare.Env, email: string, code: string) => sha256Hex(`${env.OTP_PEPPER}:${email}:${code}`);

export function authRoutes(getSender: (env: Cloudflare.Env) => EmailSender) {
  const auth = new Hono<AppEnv>();

  auth.post("/otp/request", async (c) => {
    const body = await c.req.json().catch(() => null);
    const email = normalizeEmail(body?.email);
    if (!email) return c.json({ error: "invalid_email" }, 400);

    if (!c.env.OTP_PEPPER) return c.json({ error: "unavailable" }, 503);
    const sender = getSender(c.env); // throws before anything is stored if email is not configured
    const now = c.get("now");
    const db = c.env.DB;

    if (!(await allow(db, `otp:ip:${await sha256Hex(c.env.OTP_PEPPER + ":" + clientIp(c.req.raw))}`, 20, HOUR, now))) return c.json({ error: "rate_limited" }, 429);
    if (!(await allow(db, `otp:email:${await sha256Hex(c.env.OTP_PEPPER + ":" + email)}`, 5, HOUR, now))) return c.json({ error: "rate_limited" }, 429);

    const existing = await db.prepare("SELECT created_at FROM otp_codes WHERE email = ?").bind(email).first<{ created_at: number }>();
    if (existing && now - existing.created_at < RESEND_GAP_MS) return c.json({ error: "retry_later" }, 429);

    const code = randomCode();
    await db
      .prepare(
        "INSERT INTO otp_codes (email, code_hash, expires_at, attempts, created_at) VALUES (?, ?, ?, 0, ?) " +
          "ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, created_at = excluded.created_at"
      )
      .bind(email, await otpHash(c.env, email, code), now + OTP_MINUTES * 60_000, now)
      .run();

    try {
      const sent = await sender.send({ to: email, ...otpEmail(code, OTP_MINUTES) });
      // For tracing a missing email in the provider's dashboard. No address and no code: just that one was sent, and its id.
      await db.prepare("INSERT INTO email_log (id, kind, provider_id, sent_at) VALUES (?, 'otp', ?, ?)").bind(crypto.randomUUID(), sent.id, now).run()
        .catch((e) => console.error("email_log insert failed", e));
    } catch (err) {
      await db.prepare("DELETE FROM otp_codes WHERE email = ? AND code_hash = ?").bind(email, await otpHash(c.env, email, code)).run();
      console.error("OTP delivery failed");
      return c.json({ error: "email_failed" }, 502);
    }
    // Same answer whether or not the address already has an account.
    return c.json({ ok: true });
  });

  auth.post("/otp/verify", async (c) => {
    const body = await c.req.json().catch(() => null);
    const email = normalizeEmail(body?.email);
    if (!c.env.OTP_PEPPER) return c.json({ error: "unavailable" }, 503);
    const code = typeof body?.code === "string" ? body.code.trim() : "";
    if (!email || !/^\d{6}$/.test(code)) return c.json({ error: "invalid_code" }, 400);

    const now = c.get("now");
    const db = c.env.DB;
    if (!(await allow(db, `verify:ip:${await sha256Hex(c.env.OTP_PEPPER + ":" + clientIp(c.req.raw))}`, 60, HOUR, now))) return c.json({ error: "rate_limited" }, 429);

    // Count the attempt first, in one statement, so parallel guesses cannot beat the limit.
    const row = await db
      .prepare("UPDATE otp_codes SET attempts = attempts + 1 WHERE email = ? RETURNING code_hash, expires_at, attempts")
      .bind(email)
      .first<{ code_hash: string; expires_at: number; attempts: number }>();
    if (!row || row.expires_at <= now) return c.json({ error: "invalid_code" }, 400);
    if (row.attempts > OTP_MAX_ATTEMPTS) {
      await db.prepare("DELETE FROM otp_codes WHERE email = ? AND code_hash = ?").bind(email, row.code_hash).run();
      return c.json({ error: "too_many_attempts" }, 429);
    }
    if (!safeEqual(row.code_hash, await otpHash(c.env, email, code))) return c.json({ error: "invalid_code" }, 400);

    const account = await db.prepare("SELECT id, role FROM users WHERE email = ?").bind(email).first<{ id: string; role: string }>();
    let step: number | null = null;
    if (account?.role === "admin") {
      step = await adminStep(c.env, account.id, body?.authenticator, now);
      if (step === null) return c.json({ error: "authenticator_required" }, 401);
    }
    const consumed = await db.prepare("DELETE FROM otp_codes WHERE email = ? AND code_hash = ? AND expires_at > ? AND attempts <= ? RETURNING email")
      .bind(email, row.code_hash, now, OTP_MAX_ATTEMPTS).first();
    if (!consumed) return c.json({ error: "invalid_code" }, 400);
    await db.prepare("INSERT INTO users (id, email, created_at) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING").bind(crypto.randomUUID(), email, now).run();
    const user = await db.prepare("SELECT id, email, name, role FROM users WHERE email = ?").bind(email).first<SessionUser>();
    if (!user) return c.json({ error: "internal" }, 500);

    const admin = user.role === "admin";
    if (admin) {
      if (step === null || user.id !== account?.id) return c.json({ error: "invalid_code" }, 400);
      const accepted = await db.prepare("UPDATE users SET last_totp_step = ? WHERE id = ? AND (last_totp_step IS NULL OR last_totp_step < ?) RETURNING id")
        .bind(step, user.id, step).first();
      if (!accepted) return c.json({ error: "invalid_code" }, 400);
    }
    await startSession(c, user, { admin, returning: !!account });
    return c.json({ user });
  });

  /** A new session for a signed-in user: the cookie, and for a returning user an email about the new sign-in. */
  async function startSession(c: Context<AppEnv>, user: SessionUser, { admin, returning }: { admin: boolean; returning: boolean }) {
    const now = c.get("now");
    const token = randomToken();
    await c.env.DB
      .prepare("INSERT INTO sessions (id_hash, user_id, expires_at, created_at, mfa_at, last_seen, public_id) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(await sha256Hex(token), user.id, now + (admin ? ADMIN_MAX : SESSION_DAYS * 86_400_000), now, admin ? now : null, now, crypto.randomUUID())
      .run();
    c.set("user", user);
    setSessionCookie(c, token, admin);
    // Notify returning users on every new session. No tracking cookie or device fingerprint.
    if (returning) {
      const notify = async () => {
        try {
          await getSender(c.env).send({ to: user.email, ...signInAlert(now) });
        } catch { console.error("sign-in notification failed"); }
      };
      const work = notify();
      try { c.executionCtx.waitUntil(work); } catch { await work; }
    }
  }

  // ----- Continue with Google (lib/google.ts) -----
  auth.get("/options", (c) => c.json({ google: googleEnabled(c.env) }));

  auth.get("/google/start", async (c) => {
    const next = safeNext(c.req.query("next"), HOME);
    if (!googleEnabled(c.env) || !c.env.OTP_PEPPER) return c.redirect(withGoogleError(next, "unavailable"));
    const now = c.get("now");
    if (!(await allow(c.env.DB, `google:ip:${await sha256Hex(c.env.OTP_PEPPER + ":" + clientIp(c.req.raw))}`, 30, HOUR, now))) {
      return c.redirect(withGoogleError(next, "rate_limited"));
    }
    const saved = { state: randomToken(), verifier: randomToken(), nonce: randomToken(), next };
    setCookie(c, GOOGLE_COOKIE, JSON.stringify(saved), { prefix: "host", httpOnly: true, secure: true, sameSite: "Lax", path: "/", maxAge: GOOGLE_MINUTES * 60 });
    const query = new URLSearchParams({
      client_id: c.env.GOOGLE_CLIENT_ID!, redirect_uri: googleRedirectUri(c.env, c.req.url), response_type: "code", scope: "openid email profile",
      state: saved.state, nonce: saved.nonce, code_challenge: await pkceChallenge(saved.verifier), code_challenge_method: "S256", prompt: "select_account"
    });
    return c.redirect(`${GOOGLE_AUTH_URL}?${query}`);
  });

  auth.get("/google/callback", async (c) => {
    const saved = readGoogleState(getCookie(c, GOOGLE_COOKIE, "host"));
    deleteCookie(c, GOOGLE_COOKIE, { prefix: "host", secure: true, path: "/" });
    const next = safeNext(saved?.next, HOME);
    const fail = (reason: string) => c.redirect(withGoogleError(next, reason));
    if (!googleEnabled(c.env) || !c.env.OTP_PEPPER) return fail("unavailable");
    if (c.req.query("error")) return fail("cancelled"); // the person closed Google's page or said no
    const state = c.req.query("state"), code = c.req.query("code");
    if (!saved || !state || !code || !safeEqual(state, saved.state)) return fail("failed");
    const now = c.get("now");
    const db = c.env.DB;
    if (!(await allow(db, `google:ip:${await sha256Hex(c.env.OTP_PEPPER + ":" + clientIp(c.req.raw))}`, 30, HOUR, now))) return fail("rate_limited");

    let idToken: unknown;
    try {
      const res = await fetch(GOOGLE_TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code, client_id: c.env.GOOGLE_CLIENT_ID!, client_secret: c.env.GOOGLE_CLIENT_SECRET!,
          redirect_uri: googleRedirectUri(c.env, c.req.url), grant_type: "authorization_code", code_verifier: saved.verifier
        })
      });
      if (!res.ok) { console.error("google token exchange failed", res.status); return fail("failed"); }
      idToken = ((await res.json()) as { id_token?: unknown }).id_token;
    } catch {
      console.error("google token exchange failed");
      return fail("failed");
    }
    const email = normalizeEmail(verifiedGoogleEmail(idToken, c.env.GOOGLE_CLIENT_ID!, saved.nonce, now));
    if (!email) return fail("failed");

    const account = await db.prepare("SELECT id, role FROM users WHERE email = ?").bind(email).first<{ id: string; role: string }>();
    if (account?.role === "admin") return fail("staff");
    await db.prepare("INSERT INTO users (id, email, created_at) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING").bind(crypto.randomUUID(), email, now).run();
    const user = await db.prepare("SELECT id, email, name, role FROM users WHERE email = ?").bind(email).first<SessionUser>();
    if (!user || user.role === "admin") return fail("failed");
    await startSession(c, user, { admin: false, returning: !!account });
    return c.redirect(next);
  });

  auth.post("/logout-all", requireUser, async (c) => {
    await c.env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(c.get("user").id).run();
    clearSessionCookie(c);
    return c.json({ ok: true });
  });

  auth.delete("/sessions/:id", requireUser, async (c) => {
    const current = await sha256Hex(readSessionToken(c)!);
    const removed = await c.env.DB.prepare("DELETE FROM sessions WHERE public_id = ? AND user_id = ? AND id_hash != ?")
      .bind(c.req.param("id"), c.get("user").id, current).run();
    if (!removed.meta.changes) return c.json({ error: "not_found" }, 404);
    return c.json({ ok: true });
  });

  auth.get("/security", requireUser, async (c) => {
    const id = c.get("user").id;
    const current = await sha256Hex(readSessionToken(c)!);
    const sessions = await c.env.DB.prepare("SELECT public_id, id_hash = ? AS is_current, created_at, expires_at FROM sessions WHERE user_id = ? AND expires_at > ? AND (? != 'admin' OR last_seen > ?) ORDER BY created_at DESC LIMIT 50")
      .bind(current, id, c.get("now"), c.get("user").role, c.get("now") - ADMIN_IDLE).all();
    const events = await c.env.DB.prepare("SELECT occurred_at, action, status FROM security_events WHERE actor_id = ? AND (action LIKE 'POST /api/auth/%' OR action = 'GET /api/auth/google/callback') ORDER BY id DESC LIMIT 30")
      .bind(id).all();
    return c.json({ sessions: sessions.results, events: events.results });
  });

  auth.post("/logout", async (c) => {
    const token = readSessionToken(c);
    if (token) {
      const user = await findSessionUser(c.env.DB, token, c.get("now"));
      if (user) c.set("user", user);
      await c.env.DB.prepare("DELETE FROM sessions WHERE id_hash = ?").bind(await sha256Hex(token)).run();
    }
    clearSessionCookie(c);
    return c.json({ ok: true });
  });

  auth.get("/me", requireUser, (c) => c.json({ user: c.get("user") }));

  return auth;
}
