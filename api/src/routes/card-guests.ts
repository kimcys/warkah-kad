import { guestKeys } from "../lib/guest-privacy";
// The customer's side of what guests sent: their card's RSVPs (with names), wishes and gift claims, a CSV of each, and removing a wish. Owner (or admin) only.
import { Hono } from "hono";
import { ownedCard, liveGuestSettings } from "../lib/cards";
import { requireUser, type AppEnv } from "../lib/session";
import { rsvpStats } from "./guest";

const MAX_ROWS = 5000;
export const cardGuestRoutes = new Hono<AppEnv>();
cardGuestRoutes.use("*", requireUser);

const iso = (ms: number) => new Date(ms).toISOString();

async function guestData(env: Cloudflare.Env, cardId: string, draft: Record<string, any>) {
  const db = env.DB;
  const [rsvps, wishes, claims] = await Promise.all([
    db.prepare("SELECT id, name, key_id, attendance, guests, side, created_at FROM rsvps WHERE card_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?").bind(cardId, MAX_ROWS).all<{ id: string; name: string; key_id: string | null; attendance: string; guests: number; side: string | null; created_at: number }>(),
    db.prepare("SELECT id, name, message, created_at FROM wishes WHERE card_id = ? ORDER BY created_at DESC, rowid DESC LIMIT ?").bind(cardId, MAX_ROWS).all<{ id: string; name: string; message: string; created_at: number }>(),
    db.prepare("SELECT id, gift_id, name, key_id, shared, created_at FROM gift_claims WHERE card_id = ? ORDER BY created_at, rowid LIMIT ?").bind(cardId, MAX_ROWS).all<{ id: string; gift_id: string; name: string; key_id: string | null; shared: number; created_at: number }>()
  ]);
  const keys = guestKeys(env);
  for (const [table, rows] of [["rsvps", rsvps.results], ["gift_claims", claims.results]] as const) {
    for (let i = 0; i < rows.length; i += 64) {
      await Promise.all(rows.slice(i, i + 64).map(async row => { row.name = await keys.open(table, cardId, row); }));
    }
  }
  const items: { id: string; name?: string }[] = Array.isArray(draft.gifts?.items) ? draft.gifts.items : [];
  const gifts = items.map((g) => ({
    giftId: g.id, title: g.name ?? g.id,
    claims: claims.results.filter((k) => k.gift_id === g.id).map((k) => ({ id: k.id, name: k.name, shared: !!k.shared, createdAt: iso(k.created_at) }))
  }));
  return {
    rsvps: rsvps.results.map((r) => ({ id: r.id, name: r.name, attendance: r.attendance, guests: r.guests, side: r.side ?? null, createdAt: iso(r.created_at) })),
    wishes: wishes.results.map((w) => ({ id: w.id, name: w.name, message: w.message, createdAt: iso(w.created_at) })),
    gifts
  };
}

cardGuestRoutes.get("/:id/guests", async (c) => {
  const db = c.env.DB;
  const card = await ownedCard(db, c.get("user"), c.req.param("id"));
  if (!card) return c.json({ error: "not_found" }, 404);
  return c.json({ ...(await guestData(c.env, card.id, liveGuestSettings(card))), stats: await rsvpStats(db, card.id) });
});

/** A spreadsheet must not run a guest's text as a formula, so a cell that starts like one is made plain text. */
const cell = (value: unknown) => {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
const SIDE_LABEL: Record<string, string> = { Lelaki: "Pengantin Lelaki", Perempuan: "Pengantin Perempuan" };   // older RSVPs have no side: an empty cell
const csv = (header: string[], rows: unknown[][]) => "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";

cardGuestRoutes.get("/:id/guests.csv", async (c) => {
  const db = c.env.DB;
  const card = await ownedCard(db, c.get("user"), c.req.param("id"));
  if (!card) return c.json({ error: "not_found" }, 404);
  const kind = c.req.query("kind");
  if (kind !== "rsvps" && kind !== "wishes" && kind !== "gifts") return c.json({ error: "invalid_input" }, 400);
  const data = await guestData(c.env, card.id, liveGuestSettings(card));
  const body =
    kind === "rsvps" ? csv(["Nama", "Kehadiran", "Pihak", "Bilangan tetamu", "Masa"], data.rsvps.map((r) => [r.name, r.attendance, r.side ? SIDE_LABEL[r.side] ?? "" : "", r.guests, r.createdAt]))
    : kind === "wishes" ? csv(["Nama", "Ucapan", "Masa"], data.wishes.map((w) => [w.name, w.message, w.createdAt]))
    : csv(["Hadiah", "Nama", "Masa"], data.gifts.flatMap((g) => g.claims.map((k) => [g.title, k.name, k.createdAt])));
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${card.slug}-${kind}.csv"`, "Cache-Control": "no-store" } });
});

/** Removing a wish from the card (the customer decides what their guests see). */
cardGuestRoutes.delete("/:id/wishes/:wishId", async (c) => {
  const db = c.env.DB;
  const card = await ownedCard(db, c.get("user"), c.req.param("id"));
  if (!card) return c.json({ error: "not_found" }, 404);
  const result = await db.prepare("DELETE FROM wishes WHERE id = ? AND card_id = ?").bind(c.req.param("wishId"), card.id).run();
  if (!result.meta.changes) return c.json({ error: "not_found" }, 404);
  return c.json({ ok: true });
});

// Remove a single private submission after the organiser confirms a guest request.
cardGuestRoutes.delete("/:id/guests/:kind/:entry", async (c) => {
  const db = c.env.DB;
  const card = await ownedCard(db, c.get("user"), c.req.param("id"));
  if (!card) return c.json({ error: "not_found" }, 404);
  const kind = c.req.param("kind");
  const table = kind === "rsvps" ? "rsvps" : kind === "gifts" ? "gift_claims" : null;
  if (!table) return c.json({ error: "not_found" }, 404);
  const result = await db.prepare(`DELETE FROM ${table} WHERE card_id = ? AND id = ?`).bind(card.id, c.req.param("entry")).run();
  if (!result.meta.changes) return c.json({ error: "not_found" }, 404);
  return c.json({ ok: true });
});
