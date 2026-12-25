import { maskEmail } from "../lib/security";
import { Hono } from "hono";
import * as v from "valibot";
import { ADDONS, ADDON_KEYS, TIERS } from "@warkah/card-kit";
import { cardView, parseDraft, assetsOf, statusOf, type CardRow } from "../lib/cards";
import { wakeBuilder } from "../builder";
import { recentAdmin, requireAdmin, requireUser, type AppEnv } from "../lib/session";
import { readJson } from "../lib/validate";
import { adminStats, parsePeriod } from "../lib/admin-stats";
import { adminLeads, adminWork, leadEmail, leadRows, type LeadFilter, type LeadSort } from "../lib/admin-work";

// Staff tools for the days when payment is manual: find the customer who wrote to us, then set the tier they paid for and mark the card paid.
export const adminRoutes = new Hono<AppEnv>();
adminRoutes.use("*", requireUser, requireAdmin);

/** A LIKE pattern that matches the text literally, so a search for "100%" or "a_b" means what it says. */
const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

// ---------- cards (the invitation builder). Until payment is online, an admin sets the tier a customer paid for (Asas / Premium).

adminRoutes.get("/cards", async (c) => {
  const db = c.env.DB;
  const q = (c.req.query("q") ?? "").trim().slice(0, 100);
  const rows = await db
    .prepare(
      "SELECT c.*, u.email AS owner_email FROM cards c JOIN users u ON u.id = c.owner_user_id " +
        "WHERE c.status != 'archived' AND (?1 = '' OR u.email LIKE ?2 ESCAPE '\\' OR c.id = ?1 OR c.slug LIKE ?2 ESCAPE '\\') ORDER BY c.updated_at DESC LIMIT 20"
    )
    .bind(q, like(q))
    .all<CardRow & { owner_email: string }>();
  const cards = await Promise.all(
    rows.results.map(async (row) => {
      const draft = parseDraft(row);
      return { ...cardView(row, draft, statusOf(row, draft, await assetsOf(db, row.id))), ownerEmail: maskEmail(row.owner_email) };
    })
  );
  return c.json({ cards, tiers: TIERS.map((t) => ({ id: t.id, label: t.label, priceRM: t.priceRM })), addons: ADDONS.map((a) => ({ key: a.key, label: a.label, priceRM: a.priceRM })) });
});

const TierSchema = v.pipe(
  v.strictObject({
    tier: v.optional(v.picklist(TIERS.map((t) => t.id) as [string, ...string[]])),
    addons: v.optional(v.pipe(v.array(v.picklist(ADDON_KEYS as [string, ...string[]])), v.maxLength(10))),    // the whole list: [] means none; left out means unchanged
    paid: v.optional(v.literal(true))
  }),
  v.check((o) => o.tier !== undefined || o.paid === true || o.addons !== undefined)
);

adminRoutes.patch("/cards/:id", async (c) => {
  const db = c.env.DB;
  const body = await readJson(c, TierSchema);
  if (!body) return c.json({ error: "invalid_input" }, 400);
  // `paid: true` is what a customer's payment will do later: it lets them publish. A card already live or paid is left as it is.
  const result = await db
    .prepare("UPDATE cards SET tier = COALESCE(?1, tier), addons = COALESCE(?2, addons), " +
      "draft_version = draft_version + CASE WHEN COALESCE(?1, tier) != tier OR COALESCE(?2, addons) != addons THEN 1 ELSE 0 END, " +
      "status = CASE WHEN ?3 = 1 AND status = 'draft' THEN 'paid' ELSE status END, updated_at = ?4 WHERE id = ?5 AND status != 'archived'")
    .bind(body.tier ?? null, body.addons ? JSON.stringify([...new Set(body.addons)]) : null, body.paid ? 1 : 0, c.get("now"), c.req.param("id"))
    .run();
  if (result.meta.changes === 0) return c.json({ error: "not_found" }, 404);
  const row = (await db.prepare("SELECT * FROM cards WHERE id = ?").bind(c.req.param("id")).first<CardRow>())!;
  const draft = parseDraft(row);
  return c.json({ card: cardView(row, draft, statusOf(row, draft, await assetsOf(db, row.id))) });
});

// ---------- live card updates. A published card is a static build, so an engine fix does not reach it by itself. The build server reports the engine
// version it builds with, a published card records the version it was built with, and a rebuild is queued for every live card that is behind.
// Only a card with no unpublished changes is rebuilt (it is rebuilt exactly as it is, from the version the customer approved); one that has been
// edited since publishing is skipped and gets the new engine when its customer next publishes. A rebuild is invisible to the customer, and it never
// puts back online a card that was taken down meanwhile.

async function liveState(db: D1Database) {
  const engine = (await db.prepare("SELECT value FROM settings WHERE key = 'engine'").first<{ value: string }>())?.value ?? null;
  const counts = await db
    .prepare(
      "SELECT COUNT(*) AS total, " +
        "COALESCE(SUM(CASE WHEN live_version != draft_version THEN 1 ELSE 0 END), 0) AS edited, " +
        "COALESCE(SUM(CASE WHEN live_version = draft_version AND (live_engine IS NULL OR live_engine != ?1) THEN 1 ELSE 0 END), 0) AS outdated " +
        "FROM cards WHERE status = 'live' AND live_job IS NOT NULL"
    )
    .bind(engine ?? "")
    .first<{ total: number; edited: number; outdated: number }>();
  const pending = await db.prepare("SELECT COUNT(*) AS n FROM card_jobs WHERE refresh = 1 AND state IN ('queued', 'building')").first<{ n: number }>();
  return { engine, live: counts!.total, outdated: engine ? counts!.outdated : 0, editedSinceLive: counts!.edited, pending: pending!.n };
}

adminRoutes.get("/live", async (c) => c.json(await liveState(c.env.DB)));

// The dashboard (Ringkasan, Analitik): sign-ups, cards and sales over ?days=7|30|90|all (30 by default), and the work waiting. Counts only, no customer details.
adminRoutes.get("/stats", async (c) => c.json(await adminStats(c.env.DB, c.get("now"), parsePeriod(c.req.query("days")))));

// Kerja: every paid order not yet delivered, oldest first, against the promised working days; and the other things to look at.
adminRoutes.get("/work", async (c) => c.json({ ...(await adminWork(c.env.DB, c.get("now"))), live: await liveState(c.env.DB) }));

// Prospek: accounts with unpaid cards, most likely to buy first. ?filter=hot|soon|all &sort=score|event|recent &offset= &limit= (at most 50).
const leadFilter = (s: string | undefined): LeadFilter => (s === "soon" || s === "all" ? s : "hot");
adminRoutes.get("/leads", async (c) => {
  const sort: LeadSort = c.req.query("sort") === "event" ? "event" : c.req.query("sort") === "recent" ? "recent" : "score";
  const offset = Math.max(0, Math.min(10_000, Number.parseInt(c.req.query("offset") ?? "0", 10) || 0));
  const limit = Math.max(1, Math.min(50, Number.parseInt(c.req.query("limit") ?? "25", 10) || 25));
  return c.json(await adminLeads(c.env.DB, c.get("now"), { filter: leadFilter(c.req.query("filter")), sort, offset, limit }));
});

// One lead's email address, shown on request (as a request's WhatsApp number is): staff who signed in again within 15 minutes.
adminRoutes.post("/leads/:uid/contact", recentAdmin, async (c) => {
  const email = await leadEmail(c.env.DB, c.req.param("uid"));
  return email ? c.json({ email }) : c.json({ error: "not_found" }, 404);
});

/** A spreadsheet must not run a customer's text as a formula, so a cell that starts like one is made plain text (as the guest CSV does). */
const cell = (value: unknown) => {
  let s = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
const iso = (ms: number | null) => (ms ? new Date(ms + 8 * 3_600_000).toISOString().slice(0, 16).replace("T", " ") : "");

// The leads as a spreadsheet (one row per card, with the full email): a POST, for staff who signed in again within 15 minutes; recorded like every staff call.
adminRoutes.post("/leads/export", recentAdmin, async (c) => {
  const filter = leadFilter(c.req.query("filter"));
  const rows = await leadRows(c.env.DB, c.get("now"), filter);
  const header = ["Email", "Nama", "Alamat kad", "Produk", "Pakej", "Rekaan", "Bahasa", "Kemajuan %", "Pratonton", "Mula bayar", "Bayaran gagal", "Tarikh majlis", "Hari lagi", "Nilai RM", "Skor", "Aktif terakhir", "Dicipta"];
  const body = "\ufeff" + [header, ...rows.map(({ email, card: k }) => [email, k.names, k.slug, k.product, k.tier, k.theme ?? "", k.lang, k.progress, k.previewed ? "ya" : "", iso(k.checkoutAt), iso(k.failedAt),
    k.event ?? "", k.eventInDays ?? "", k.valueSen === null ? "" : (k.valueSen / 100).toFixed(2) + (k.estimate ? "~" : ""), k.score, iso(k.updatedAt), iso(k.createdAt)])]
    .map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
  return new Response(body, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="prospek-${filter}.csv"`, "Cache-Control": "no-store" } });
});

adminRoutes.post("/live/refresh", async (c) => {
  const db = c.env.DB;
  const state = await liveState(db);
  if (!state.engine) return c.json({ error: "engine_unknown" }, 409);   // no build server has reported in yet: nothing to compare against
  const result = await db
    .prepare(
      "INSERT INTO card_jobs (id, card_id, kind, draft_version, refresh, created_at) " +
        "SELECT lower(hex(randomblob(16))), k.id, 'publish', k.live_version, 1, ?1 FROM cards k " +
        "WHERE k.status = 'live' AND k.live_job IS NOT NULL AND k.live_version = k.draft_version AND (k.live_engine IS NULL OR k.live_engine != ?2) " +
        "AND NOT EXISTS (SELECT 1 FROM card_jobs j WHERE j.card_id = k.id AND j.kind = 'publish' AND j.state IN ('queued', 'building')) LIMIT 500"
    )
    .bind(c.get("now"), state.engine)
    .run();
  const queued = result.meta.changes ?? 0;
  if (queued) { try { c.executionCtx.waitUntil(wakeBuilder(c.env).catch((e) => console.error("wake builder failed", e))); } catch { /* no execution context (tests) */ } }
  return c.json({ queued, ...(await liveState(db)) });
});
