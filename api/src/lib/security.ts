import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "./session";
import { safeEqual } from "./crypto";

export const ADMIN_MAX = 8 * 3_600_000;
export const ADMIN_IDLE = 15 * 60_000;

export function maskEmail(email: string) {
  return email.slice(0, 1) + "***@" + email.split("@").pop();
}

// RFC 6238 with 30-second steps, SHA-1 and six digits for authenticator compatibility.
export async function adminStep(env: Cloudflare.Env, id: string, value: unknown, now: number) {
  let seed: unknown;
  try { seed = JSON.parse(env.ADMIN_TOTP_KEYS || "{}")[id]; } catch { return null; }
  if (typeof seed !== "string" || !/^[A-Z2-7]{32}$/.test(seed)) return null;
  if (typeof value !== "string" || !/^\d{6}$/.test(value)) return null;
  const bits = Array.from(seed, ch => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(ch).toString(2).padStart(5, "0")).join("");
  const bytes = Uint8Array.from(bits.match(/.{8}/g)!, part => parseInt(part, 2));
  const key = await crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  for (const offset of [0, -1, 1]) {
    const step = Math.floor(now / 30000) + offset;
    const counter = new DataView(new ArrayBuffer(8));
    counter.setBigUint64(0, BigInt(step));
    const mac = new DataView(await crypto.subtle.sign("HMAC", key, counter));
    const number = mac.getUint32(mac.getUint8(19) & 15) & 0x7fffffff;
    if (safeEqual(String(number % 1_000_000).padStart(6, "0"), value)) return step;
  }
  return null;
}

// Store the route pattern only. URLs, query strings, form values, cookies and IPs stay out of the log.
export const audit: MiddlewareHandler<AppEnv> = async (c, next) => {
  await next();
  const actor = c.get("user");
  const route = c.req.routePath || "";
  if (!route.startsWith("/api/auth/") && !route.startsWith("/api/admin/") && !actor) return;
  if (route === "/api/auth/me" || route.endsWith("/security")) return;
  // A finished Google sign-in is a GET (Google sends the browser back), and is recorded like an emailed-code sign-in.
  if (c.req.method === "GET" && actor?.role !== "admin" && !/guests|export|download|media|zip/.test(route) && route !== "/api/auth/google/callback") return;
  const resource = c.req.param("id") || c.req.param("pid") || c.req.param("eventId") || c.req.param("weddingId");
  const id = resource && /^[a-f0-9-]{36}$/i.test(resource) ? resource : null;
  await c.env.DB.prepare("INSERT INTO security_events(occurred_at, actor_id, action, resource_id, status) VALUES (?,?,?,?,?)")
    .bind(c.get("now"), actor?.id ?? null, c.req.method + " " + route, id, c.res.status).run()
    .catch(() => console.error("security event write failed"));
};
