import { recentAdmin } from "../lib/session";
import { maskEmail } from "../lib/security";
// Existing Reka Khas requests are retained for the customer and staff.
import { Hono } from "hono";
import * as v from "valibot";
import { requireAdmin, requireUser, type AppEnv } from "../lib/session";
import { readJson } from "../lib/validate";

const STATUSES = ["new", "talking", "accepted", "declined", "done"] as const;
const PatchSchema = v.pipe(
  v.strictObject({ status: v.optional(v.picklist(STATUSES)), adminNote: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(500))) }),
  v.check((o) => o.status !== undefined || o.adminNote !== undefined)
);

interface RequestRow {
  id: string; owner_user_id: string; card_id: string | null; name: string; phone: string; brief: string; links: string | null;
  wedding_date: string | null; status: string; admin_note: string | null; created_at: number; updated_at: number;
}
/** What the customer sees of their own request (never the team's private note). */
const mine = (r: RequestRow) => ({ id: r.id, cardId: r.card_id, name: r.name, brief: r.brief, links: r.links, weddingDate: r.wedding_date, status: r.status, createdAt: r.created_at });
export function requestRoutes() {
  const routes = new Hono<AppEnv>();
  routes.use("*", requireUser);

  routes.post("/", (c) => c.json({ error: "custom_unavailable" }, 403));

  routes.get("/", async (c) => {
    const rows = await c.env.DB.prepare("SELECT * FROM custom_requests WHERE owner_user_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 50").bind(c.get("user").id).all<RequestRow>();
    return c.json({ requests: rows.results.map(mine) });
  });
  return routes;
}

/** The team's side, mounted under /api/admin. */
export const adminRequestRoutes = new Hono<AppEnv>();
adminRequestRoutes.use("*", requireUser, requireAdmin);

adminRequestRoutes.get("/requests", async (c) => {
  const asked = c.req.query("status") ?? "";
  const status = (STATUSES as readonly string[]).includes(asked) ? asked : "";      // anything else lists them all
  const rows = await c.env.DB.prepare(
    `SELECT r.*, u.email AS owner_email, k.slug AS card_slug FROM custom_requests r JOIN users u ON u.id = r.owner_user_id LEFT JOIN cards k ON k.id = r.card_id WHERE (?1 = '' OR r.status = ?1) ORDER BY CASE r.status WHEN 'new' THEN 0 WHEN 'talking' THEN 1 ELSE 2 END, r.created_at DESC LIMIT 100`
  ).bind(status).all<RequestRow & { owner_email: string; card_slug: string | null }>();
  return c.json({
    statuses: STATUSES,
    requests: rows.results.map((r) => ({ ...mine(r), phone: "***" + r.phone.slice(-4), ownerEmail: maskEmail(r.owner_email), cardSlug: r.card_slug, adminNote: r.admin_note, updatedAt: r.updated_at }))
  });
});

adminRequestRoutes.patch("/requests/:id", async (c) => {
  const body = await readJson(c, PatchSchema);
  if (!body) return c.json({ error: "invalid_input" }, 400);
  const result = await c.env.DB.prepare("UPDATE custom_requests SET status = COALESCE(?1, status), admin_note = COALESCE(?2, admin_note), updated_at = ?3 WHERE id = ?4")
    .bind(body.status ?? null, body.adminNote ?? null, c.get("now"), c.req.param("id")).run();
  if (!result.meta.changes) return c.json({ error: "not_found" }, 404);
  return c.json({ ok: true });
});

adminRequestRoutes.post("/requests/:id/contact", recentAdmin, async (c) => {
  const row = await c.env.DB.prepare("SELECT phone FROM custom_requests WHERE id = ?").bind(c.req.param("id")).first<{ phone: string }>();
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json({ phone: row.phone });
});
