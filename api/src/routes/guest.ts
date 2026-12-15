import { sha256Hex } from "../lib/crypto";
import { guestKeys } from "../lib/guest-privacy";
// What guests do on a published card, at /api/g/<slug>/...: send an RSVP or a wish, claim a gift, and read the wishes, the gift claims and the RSVP counts the
// card shows. No account: anyone who has the card can. Everything is rate limited, checked, and written to the card's own rows. The customer reads it all
// (with names) in their account (routes/cards.ts, /:id/guests); the counts here are public, like the card's own "guests coming" figure.
import { Hono } from "hono";
import * as v from "valibot";
import { liveGuestSettings, type CardRow } from "../lib/cards";
import { allow } from "../lib/ratelimit";
import type { AppEnv } from "../lib/session";
import { readJson } from "../lib/validate";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const GROUP_MIN_PRICE = 500;             // RM: gifts above this can be shared (the card's own default, gifts.groupMinPrice)
const MAX_WISHES_PAGE = 50;

const text = (max: number) => v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(max));
const noticeVersion = v.optional(v.literal("2026-12-15"));
const WishSchema = v.strictObject({ noticeVersion, name: text(80), message: text(180) });
const RsvpSchema = v.strictObject({
  noticeVersion, name: text(80),
  attendance: v.picklist(["Hadir", "Tidak Hadir"]),
  guests: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(50)),
  side: v.optional(v.picklist(["Lelaki", "Perempuan"]))   // the guest's family; cards published before it existed do not send it
});
const GiftSchema = v.strictObject({ noticeVersion, giftId: v.pipe(v.string(), v.regex(/^g\d{1,3}$/)), name: text(80) });

export const guestRoutes = new Hono<AppEnv>();

// The card and the API may be on different hosts (CARD_HOST vs PUBLIC_ORIGIN), so the browser needs permission to call across; nothing here uses cookies.
guestRoutes.use("*", async (c, next) => {
  const origin = c.req.header("Origin");
  const own = new URL(c.req.url).origin;
  const allowed = new Set([own, c.env.PUBLIC_ORIGIN, c.env.CARD_HOST ? `https://${c.env.CARD_HOST}` : ""]);
  if (origin && allowed.has(origin)) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Vary", "Origin");
    c.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    c.header("Access-Control-Allow-Headers", "Content-Type");
    c.header("Access-Control-Max-Age", "600");
  }
  if (c.req.method === "OPTIONS") return c.body(null, 204);
  await next();
});

const clientIp = (req: Request) => req.headers.get("cf-connecting-ip") ?? "unknown";

/** The live card at this address; anything else (not published, taken down) answers not found, so a card nobody can see gathers nothing. */
async function liveCard(db: D1Database, slug: string): Promise<CardRow | null> {
  return db.prepare("SELECT * FROM cards WHERE slug = ? AND status = 'live'").bind(slug.toLowerCase()).first<CardRow>();
}

/** Per visitor and per card, so one phone cannot fill a card and one card cannot use up the database. */
async function throttle(c: { env: Cloudflare.Env; req: { raw: Request } }, card: CardRow, kind: string, perVisitor: number, perCardPerDay: number, now: number) {
  const db = c.env.DB;
  if (!(await allow(db, `g:${kind}:${card.id}:${await sha256Hex(c.env.OTP_PEPPER + ":" + clientIp(c.req.raw))}`, perVisitor, HOUR, now))) return false;
  return allow(db, `g:${kind}:${card.id}`, perCardPerDay, DAY, now);
}

guestRoutes.post("/:slug/wishes", async (c) => {
  const db = c.env.DB;
  const card = await liveCard(db, c.req.param("slug"));
  if (!card) return c.json({ error: "not_found" }, 404);
  const settings = liveGuestSettings(card);
  if (settings.features?.wishes === false) return c.json({ error: "not_found" }, 404);
  const body = await readJson(c, WishSchema);
  if (!body) return c.json({ error: "invalid_input" }, 400);
  const now = c.get("now");
  if (!(await throttle(c, card, "wish", 10, 500, now))) return c.json({ error: "rate_limited" }, 429);
  await db.prepare("INSERT INTO wishes (id, card_id, name, message, created_at, notice_version) VALUES (?, ?, ?, ?, ?, ?)").bind(crypto.randomUUID(), card.id, body.name, body.message, now, body.noticeVersion ?? null).run();
  return c.json({ ok: true }, 201);
});

guestRoutes.get("/:slug/wishes", async (c) => {
  const db = c.env.DB;
  const card = await liveCard(db, c.req.param("slug"));
  if (!card) return c.json({ error: "not_found" }, 404);
  const settings = liveGuestSettings(card);
  if (settings.features?.wishes === false) return c.json({ error: "not_found" }, 404);
  const size = Math.min(Math.max(Number.parseInt(c.req.query("size") ?? "3", 10) || 3, 1), MAX_WISHES_PAGE);
  const total = (await db.prepare("SELECT COUNT(*) AS n FROM wishes WHERE card_id = ?").bind(card.id).first<{ n: number }>())!.n;
  const totalPages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(Number.parseInt(c.req.query("page") ?? "1", 10) || 1, 1), totalPages);
  const rows = await db.prepare("SELECT name, message, created_at FROM wishes WHERE card_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?").bind(card.id, size, (page - 1) * size).all<{ name: string; message: string; created_at: number }>();
  return c.json({ wishes: rows.results.map((w) => ({ name: w.name, message: w.message, createdAt: new Date(w.created_at).toISOString() })), page, totalPages, hasMore: page < totalPages });
});

guestRoutes.post("/:slug/rsvps", async (c) => {
  const db = c.env.DB;
  const card = await liveCard(db, c.req.param("slug"));
  if (!card) return c.json({ error: "not_found" }, 404);
  const settings = liveGuestSettings(card);
  if (settings.features?.rsvp === false) return c.json({ error: "not_found" }, 404);
  const now = c.get("now");
  if (typeof settings.rsvpCutoff === "number" && now >= settings.rsvpCutoff) {
    return c.json({ error: "rsvp_closed" }, 409);
  }
  const body = await readJson(c, RsvpSchema);
  if (!body) return c.json({ error: "invalid_input" }, 400);
  if (!(await throttle(c, card, "rsvp", 10, 500, now))) return c.json({ error: "rate_limited" }, 429);
  // Not coming = 0 guests; coming = at least 1 and at most what the card allows for one RSVP (the customer's own setting, 2 by default).
  const max = Math.min(Math.max(Number(settings.rsvp?.maxGuests) || 2, 1), 50);
  const guests = body.attendance === "Tidak Hadir" ? 0 : Math.min(Math.max(body.guests, 1), max);
  const id = crypto.randomUUID();
  const sealed = await guestKeys(c.env).seal("rsvps", card.id, id, body.name);
  await db.prepare("INSERT INTO rsvps (id, card_id, name, attendance, guests, side, created_at, key_id, notice_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").bind(id, card.id, sealed.name, body.attendance, guests, body.side ?? null, now, sealed.keyId, body.noticeVersion ?? null).run();
  return c.json({ ok: true }, 201);
});

guestRoutes.get("/:slug/rsvp-stats", async (c) => {
  const card = await liveCard(c.env.DB, c.req.param("slug"));
  if (!card) return c.json({ error: "not_found" }, 404);
  const settings = liveGuestSettings(card);
  if (settings.features?.rsvp === false) return c.json({ error: "not_found" }, 404);
  return c.json(await rsvpStats(c.env.DB, card.id));
});

export async function rsvpStats(db: D1Database, cardId: string) {
  const r = await db
    .prepare(
      "SELECT COALESCE(SUM(CASE WHEN attendance = 'Hadir' THEN 1 ELSE 0 END), 0) AS attending, " +
        "COALESCE(SUM(CASE WHEN attendance = 'Tidak Hadir' THEN 1 ELSE 0 END), 0) AS notAttending, " +
        "COALESCE(SUM(CASE WHEN attendance = 'Hadir' THEN guests ELSE 0 END), 0) AS guests FROM rsvps WHERE card_id = ?"
    )
    .bind(cardId)
    .first<{ attending: number; notAttending: number; guests: number }>();
  return { guests: r!.guests, attending: r!.attending, notAttending: r!.notAttending };
}

guestRoutes.get("/:slug/gifts", async (c) => {
  const db = c.env.DB;
  const card = await liveCard(db, c.req.param("slug"));
  if (!card) return c.json({ error: "not_found" }, 404);
  const settings = liveGuestSettings(card);
  if (settings.features?.gifts === false) return c.json({ error: "not_found" }, 404);
  // Preserve the array shape for older published cards, without names or claim timestamps.
  const rows = await db.prepare("SELECT gift_id FROM gift_claims WHERE card_id = ?").bind(card.id).all<{ gift_id: string }>();
  const claims: Record<string, { name: string }[]> = {};
  for (const r of rows.results) (claims[r.gift_id] ||= []).push({ name: "Tetamu" });
  return c.json({ claims });
});

guestRoutes.post("/:slug/gifts", async (c) => {
  const db = c.env.DB;
  const card = await liveCard(db, c.req.param("slug"));
  if (!card) return c.json({ error: "not_found" }, 404);
  const settings = liveGuestSettings(card);
  if (settings.features?.gifts === false) return c.json({ error: "not_found" }, 404);
  const body = await readJson(c, GiftSchema);
  if (!body) return c.json({ error: "invalid_input" }, 400);
  const now = c.get("now");
  if (!(await throttle(c, card, "gift", 20, 500, now))) return c.json({ error: "rate_limited" }, 429);
  // Whether a gift is shared is decided here from its price, never by the visitor.
  const gift = (Array.isArray(settings.gifts?.items) ? settings.gifts.items : []).find((g: { id?: string }) => g?.id === body.giftId);
  if (!gift) return c.json({ error: "not_found" }, 404);
  const limit = Number(settings.gifts?.groupMinPrice) || GROUP_MIN_PRICE;
  const shared = Number.parseFloat(String(gift.price ?? "").replace(/[^\d.]/g, "")) > limit ? 1 : 0;
  try {
    const id = crypto.randomUUID();
    const sealed = await guestKeys(c.env).seal("gift_claims", card.id, id, body.name);
    await db.prepare("INSERT INTO gift_claims (id, card_id, gift_id, name, shared, created_at, key_id, notice_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").bind(id, card.id, body.giftId, sealed.name, shared, now, sealed.keyId, body.noticeVersion ?? null).run();
  } catch (err) {
    if (String((err as Error).message).includes("UNIQUE")) return c.json({ error: "taken" }, 409);   // a single gift, already claimed (also when two guests tap at once)
    throw err;
  }
  return c.json({ ok: true }, 201);
});
