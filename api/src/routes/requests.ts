// Reka Khas requests: a customer describes the theme they want the Warkah team to design; every admin is emailed, the customer gets a receipt, and an admin
// follows the request up (WhatsApp) and records where it is. Customers see only their own requests.
import { Hono } from "hono";
import * as v from "valibot";
import type { EmailSender } from "../lib/email";
import { escapeHtml, oneLine } from "../lib/emails";
import { allow } from "../lib/ratelimit";
import { requireAdmin, requireUser, type AppEnv } from "../lib/session";
import { readJson } from "../lib/validate";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const MAX_OPEN = 3;     // a customer may have this many requests waiting at a time
const STATUSES = ["new", "talking", "accepted", "declined", "done"] as const;

const text = (max: number, min = 1) => v.pipe(v.string(), v.trim(), v.minLength(min), v.maxLength(max));
const Ymd = v.pipe(v.string(), v.regex(/^\d{4}-\d{2}-\d{2}$/));
const CreateSchema = v.strictObject({
  name: text(80),
  phone: v.pipe(v.string(), v.trim(), v.regex(/^\+?[\d\s-]{8,16}$/)),
  brief: text(1500, 10),
  links: v.optional(text(500)),
  weddingDate: v.optional(Ymd),
  cardId: v.optional(v.string())
});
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
const digits = (phone: string) => { const d = phone.replace(/\D/g, ""); return d.startsWith("0") ? `6${d}` : d; };   // 012... -> 6012... for wa.me

export function requestRoutes(getSender: (env: Cloudflare.Env) => EmailSender) {
  const routes = new Hono<AppEnv>();
  routes.use("*", requireUser);

  routes.post("/", async (c) => {
    const db = c.env.DB;
    const user = c.get("user");
    const body = await readJson(c, CreateSchema);
    if (!body) return c.json({ error: "invalid_input" }, 400);
    const now = c.get("now");
    if (!(await allow(db, `request:create:${user.id}`, 5, DAY, now))) return c.json({ error: "rate_limited" }, 429);
    const open = await db.prepare("SELECT COUNT(*) AS n FROM custom_requests WHERE owner_user_id = ? AND status IN ('new', 'talking')").bind(user.id).first<{ n: number }>();
    if (open!.n >= MAX_OPEN) return c.json({ error: "too_many_open" }, 409);
    let slug: string | null = null;
    if (body.cardId) {
      const card = await db.prepare("SELECT slug FROM cards WHERE id = ? AND owner_user_id = ? AND status != 'archived'").bind(body.cardId, user.id).first<{ slug: string }>();
      if (!card) return c.json({ error: "not_found" }, 404);       // somebody else's card (or none) is not theirs to name
      slug = card.slug;
    }
    const id = crypto.randomUUID();
    await db.prepare("INSERT INTO custom_requests (id, owner_user_id, card_id, name, phone, brief, links, wedding_date, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9)")
      .bind(id, user.id, body.cardId ?? null, body.name, digits(body.phone), body.brief, body.links ?? null, body.weddingDate ?? null, now).run();

    // Tell the team, and give the customer a receipt. A failed email never fails the request: it is saved, and the admin screen lists it.
    try {
      const sender = getSender(c.env);
      const admins = (await db.prepare("SELECT email FROM users WHERE role = 'admin'").all<{ email: string }>()).results;
      const wa = `https://wa.me/${digits(body.phone)}`;
      for (const a of admins) {
        await sender.send({
          to: a.email, subject: oneLine(`Permintaan Reka Khas baharu: ${body.name}`),
          text: `Permintaan Reka Khas baharu\n\nNama: ${body.name}\nE-mel: ${user.email}\nWhatsApp: ${wa}\nTarikh majlis: ${body.weddingDate ?? "-"}\nKad: ${slug ?? "-"}\n\n${body.brief}\n\n${body.links ?? ""}`,
          html: `<p><strong>Permintaan Reka Khas baharu</strong></p><p>Nama: ${escapeHtml(body.name)}<br>E-mel: ${escapeHtml(user.email)}<br>WhatsApp: <a href="${escapeHtml(wa)}">${escapeHtml(digits(body.phone))}</a><br>Tarikh majlis: ${escapeHtml(body.weddingDate ?? "-")}<br>Kad: ${escapeHtml(slug ?? "-")}</p><p>${escapeHtml(body.brief).replace(/\n/g, "<br>")}</p>${body.links ? `<p>${escapeHtml(body.links).replace(/\n/g, "<br>")}</p>` : ""}`
        }).catch((e) => console.error("request email to admin failed", e));
      }
      await sender.send({
        to: user.email, subject: "Kami telah menerima permintaan Reka Khas anda",
        text: `Salam sejahtera ${body.name},\n\nKami telah menerima permintaan Reka Khas anda. Pasukan Warkah akan menghubungi anda di WhatsApp (${digits(body.phone)}) tidak lama lagi.\n\nYang benar,\nPasukan Warkah Kad`,
        html: `<p>Salam sejahtera ${escapeHtml(body.name)},</p><p>Kami telah menerima permintaan Reka Khas anda. Pasukan Warkah akan menghubungi anda di WhatsApp (${escapeHtml(digits(body.phone))}) tidak lama lagi.</p><p>Yang benar,<br>Pasukan Warkah Kad</p>`
      }).catch((e) => console.error("request receipt failed", e));
    } catch (e) { console.error("request emails not sent", e); }
    const row = (await db.prepare("SELECT * FROM custom_requests WHERE id = ?").bind(id).first<RequestRow>())!;
    return c.json({ request: mine(row) }, 201);
  });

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
    requests: rows.results.map((r) => ({ ...mine(r), phone: r.phone, whatsapp: `https://wa.me/${r.phone}`, ownerEmail: r.owner_email, cardSlug: r.card_slug, adminNote: r.admin_note, updatedAt: r.updated_at }))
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
