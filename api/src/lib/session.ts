import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { ADMIN_IDLE, ADMIN_MAX } from "./security";
import { sha256Hex } from "./crypto";

export const SESSION_DAYS = 30;

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  role: "customer" | "admin";
}

export type AppEnv = {
  Bindings: Cloudflare.Env;
  Variables: { user: SessionUser; now: number };
};

const COOKIE = "session"; // stored as __Host-session (Secure, Path=/, no Domain)

export function setSessionCookie(c: Context<AppEnv>, token: string, admin = false) {
  setCookie(c, COOKIE, token, { prefix: "host", httpOnly: true, secure: true, sameSite: "Lax", path: "/", maxAge: admin ? ADMIN_MAX / 1000 : SESSION_DAYS * 86400 });
}

export function clearSessionCookie(c: Context<AppEnv>) {
  deleteCookie(c, COOKIE, { prefix: "host", secure: true, path: "/" });
}

export function readSessionToken(c: Context<AppEnv>): string | undefined {
  return getCookie(c, COOKIE, "host");
}

export async function findSessionUser(db: D1Database, token: string, now: number): Promise<SessionUser | null> {
  const idHash = await sha256Hex(token);
  const user = await db
    .prepare(
      "SELECT u.id, u.email, u.name, u.role FROM sessions s JOIN users u ON u.id = s.user_id " +
        "WHERE s.id_hash = ? AND s.expires_at > ?"
    )
    .bind(idHash, now)
    .first<SessionUser>();
  if (user?.role === "admin") {
    // An account promotion cannot upgrade an ordinary session into a staff session.
    const active = await db.prepare("UPDATE sessions SET last_seen = ? WHERE id_hash = ? AND mfa_at > ? AND last_seen > ? RETURNING user_id")
      .bind(now, idHash, now - ADMIN_MAX, now - ADMIN_IDLE).first();
    if (!active) return null;
  }
  return user;
}

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = readSessionToken(c);
  const user = token ? await findSessionUser(c.env.DB, token, c.get("now")) : null;
  if (!user) return c.json({ error: "unauthorized" }, 401);
  c.set("user", user);
  await next();
};

/** Staff only. Admin is a role on the user row, set from the command line (npm run make-admin), never through the app. */
export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get("user").role !== "admin") return c.json({ error: "forbidden" }, 403);
  await next();
};

/** State-changing requests must come from our own origin. SameSite=Lax already blocks cross-site cookies; this is the second lock. */
export const sameOriginOnly: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(c.req.method)) return next();
  // The guest API (/api/g/...) is called by published cards and uses no cookie, so there is nothing for a forged request to ride on; it has its own CORS rules.
  if (new URL(c.req.url).pathname.startsWith("/api/g/")) return next();
  // CHIP's payment callback comes from CHIP's servers and carries no cookie; the purchase it names is read back from CHIP before anything changes.
  if (new URL(c.req.url).pathname === "/api/payments/chip/callback") return next();
  const origin = c.req.header("Origin");
  if (origin && origin !== new URL(c.req.url).origin) return c.json({ error: "forbidden_origin" }, 403);
  // No Origin at all: every browser sends one on a POST, PATCH, PUT or DELETE from a page (fetch or form), so a write that rides on the session
  // cookie without one is not from our pages; it is refused unless the browser says it is same-origin (Sec-Fetch-Site). Calls without the
  // cookie are server to server and prove themselves another way: the build server's BUILD_SECRET (routes/build.ts), CHIP's callback above.
  if (!origin && readSessionToken(c) && c.req.header("Sec-Fetch-Site") !== "same-origin") return c.json({ error: "forbidden_origin" }, 403);
  await next();
};


// Require a recent second factor before disclosing addresses, contact numbers or proof snapshots.
export const recentAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = readSessionToken(c);
  const recent = token && await c.env.DB.prepare("SELECT 1 FROM sessions WHERE id_hash = ? AND user_id = ? AND mfa_at > ?")
    .bind(await sha256Hex(token), c.get("user").id, c.get("now") - ADMIN_IDLE).first();
  if (!recent) return c.json({ error: "reauthenticate" }, 401);
  await next();
};
