import { printBrief, printProduct, videoClosing } from "../../../shared/print-details.js";
import { resolveWording } from "@warkah/card-kit";
import { recentAdmin } from "../lib/session";
import { maskEmail } from "../lib/security";
import { workingDaysBetween } from "../lib/admin-work";
// Online payment (CHIP). Three groups of routes:
//   /api/cards/:id/...        the owner: start a checkout, follow it, download a delivered PDF or video
//   /api/payments/...         CHIP's callback (no session: it is checked against CHIP's API), and the pretend payment page (PAYMENT_MODE=fake)
//   /api/admin/payments/...   staff: every payment, the drafts' WhatsApp rounds, and the upload of a paid PDF or video
import { Hono } from "hono";
import * as v from "valibot";
import { createPurchase, paymentMode, PaymentUnavailable } from "../lib/chip";
import { cardLang, assetsOf, ownedCard, parseDraft, printStatus, statusOf, type CardRow } from "../lib/cards";
import { MY_STATES, PDF_PRICE_SEN, PRINT_SIZE, VIDEO_PRICE_SEN, VIDEO_WAS_SEN, cardPrice, paymentView, printPriceSen, productName, settle, type PaymentRow } from "../lib/payments";
import { allow } from "../lib/ratelimit";
import { requireAdmin, requireUser, type AppEnv } from "../lib/session";
import { readJson } from "../lib/validate";

const MINUTE = 60_000;
const MAX_PDF_BYTES = 30 * 1024 * 1024;
const MAX_VIDEO_BYTES = 95 * 1024 * 1024;   // under the Workers request-body limit (100 MB)

const line = (max: number) => v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(max));
const phone = v.pipe(v.string(), v.trim(), v.regex(/^\+?[0-9][0-9 -]{7,18}$/), v.check((s) => /^\d{8,15}$/.test(s.replace(/\D/g, ""))));
const CheckoutSchema = v.variant("kind", [
  v.strictObject({ kind: v.literal("card"), tier: v.picklist(["basic", "full"]) }),
  v.strictObject({ kind: v.literal("pdf"), whatsapp: phone, size: v.literal(PRINT_SIZE) }),
  v.strictObject({ kind: v.literal("video"), whatsapp: phone }),
  v.strictObject({
    kind: v.literal("print"), size: v.literal(PRINT_SIZE), quantity: v.pipe(v.number(), v.integer()),
    delivery: v.strictObject({
      name: line(80), phone, address: line(200),
      postcode: v.pipe(v.string(), v.trim(), v.regex(/^[0-9]{5}$/)), city: line(60), state: v.picklist(MY_STATES as unknown as [string, ...string[]])
    })
  })
]);

const siteOrigin = (c: { env: Cloudflare.Env; req: { url: string } }) => new URL(c.req.url).origin;
/** Where the customer comes back to after paying (or not): the payment's own page in the builder, which asks this API how it stands. */
const returnUrl = (origin: string, p: Pick<PaymentRow, "card_id" | "id">, outcome: string) => `${origin}/app/cards/${p.card_id}/bayaran/${p.id}?r=${outcome}`;
const reachable = (origin: string) => /^https:\/\//.test(origin) && !/\/\/(localhost|127\.|\[::1\])/.test(origin);   // CHIP cannot call back a laptop

// ---------- the owner's routes (mounted on /api/cards)
export const cardPaymentRoutes = new Hono<AppEnv>();
cardPaymentRoutes.use("*", requireUser);

/** Whether online payment is on, the prices, and this card's payments (any still pending are asked about once more). */
cardPaymentRoutes.get("/:id/payments", async (c) => {
  const db = c.env.DB;
  const row = await ownedCard(db, c.get("user"), c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  const now = c.get("now");
  let rows = (await db.prepare("SELECT * FROM payments WHERE card_id = ? ORDER BY created_at DESC LIMIT 20").bind(row.id).all<PaymentRow>()).results;
  const open = rows.filter((p) => p.status === "pending" && now - p.created_at < 24 * 60 * MINUTE).slice(0, 3);
  if (open.length) {
    try { for (const p of open) await settle(c.env, p, now); } catch (e) { console.error("settle failed", e); }
    rows = (await db.prepare("SELECT * FROM payments WHERE card_id = ? ORDER BY created_at DESC LIMIT 20").bind(row.id).all<PaymentRow>()).results;
  }
  const fresh = (await db.prepare("SELECT * FROM cards WHERE id = ?").bind(row.id).first<CardRow>()) ?? row;
  return c.json({
    online: paymentMode(c.env) !== null,
    test: paymentMode(c.env) === "fake" || c.env.PAYMENT_MODE === "test",
    prices: { basic: cardPrice({ ...fresh, status: "draft" } as CardRow, "basic"), full: cardPrice({ ...fresh, status: "draft" } as CardRow, "full"), upgrade: cardPrice(fresh, "full"), pdf: PDF_PRICE_SEN, video: VIDEO_PRICE_SEN, videoWas: VIDEO_WAS_SEN },
    card: { tier: fresh.tier, status: fresh.status },
    payments: rows.map(paymentView)
  });
});

/** Starts a checkout: records the payment, asks CHIP for a payment page, and answers with its address. */
cardPaymentRoutes.post("/:id/checkout", async (c) => {
  const db = c.env.DB;
  const user = c.get("user");
  const row = await ownedCard(db, user, c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  const mode = paymentMode(c.env);
  if (!mode) return c.json({ error: "payment_unavailable" }, 503);
  const want = await readJson(c, CheckoutSchema);
  if (!want) return c.json({ error: "invalid_input" }, 400);
  const now = c.get("now");
  if (!(await allow(db, `pay:${user.id}`, 20, 60 * MINUTE, now))) return c.json({ error: "rate_limited" }, 429);

  const testMode = Number(mode === "fake" || c.env.PAYMENT_MODE === "test");
  let proof: string | null = null;
  let amount: number | null;
  if (want.kind === "card") {
    if ((row.product ?? "digital") !== "digital") return c.json({ error: "not_digital" }, 409);
    amount = cardPrice(row, want.tier);
    if (amount === null) return c.json({ error: "already_paid" }, 409);
  } else {
    // the PDF, the printed cards and the video carry the card's own details: the names and the event must be complete first (no photos needed)
    if (row.product === "print" && want.kind === "pdf") return c.json({ error: "pdf_included" }, 409);
    const draft = parseDraft(row);
    const status = printStatus(statusOf(row, draft, await assetsOf(db, row.id)));
    if (!status.ready && row.status !== "live") return c.json({ error: "not_ready", missing: status.missing }, 409);
    const { theme, couple, host, date, venue, contacts, aturcara } = draft;
    const details = printProduct(row.product) ? printBrief(draft) : null;
    const wording = details ? null : resolveWording(draft, cardLang(row));
    proof = JSON.stringify({ ...(wording && want.kind !== "video" ? { wording } : {}), whatsapp: want.kind === "print" ? want.delivery.phone : want.whatsapp,
      // Only staff preparing the selected copy need it. Leave inactive edits in the owner's draft.
      theme, lang: cardLang(row), couple, host: details ? {parents:host?.parents,inviting:host?.inviting,print:details} : wording && want.kind !== "video" ? undefined : host, date, venue, contacts,
      // the film shows the programme on its third page (Aturcara Majlis)
      ...(want.kind === "video" && Array.isArray(aturcara) ? { aturcara } : {}),
      // the film's closing page: the doa, or a blessing for other ceremonies, and the thank-you line
      ...(want.kind === "video" && details ? { closing: videoClosing(details.kind, cardLang(row)) } : {}) });
    amount = want.kind === "pdf" ? PDF_PRICE_SEN : want.kind === "video" ? VIDEO_PRICE_SEN : printPriceSen(want.size, want.quantity, want.delivery.state);
    if (amount === null) return c.json({ error: "invalid_input" }, 400);
  }

  // a checkout for the same thing started in the last half hour is offered again rather than a second one
  const same = await db.prepare(
    "SELECT * FROM payments WHERE card_id = ?1 AND kind = ?2 AND status = 'pending' AND amount_sen = ?3 AND IFNULL(tier, '') = ?4 AND IFNULL(size, '') = ?5 AND IFNULL(delivery_json, '') = ?7 AND IFNULL(proof_json, '') = ?8 AND provider = ?9 AND test_mode = ?10 AND IFNULL(quantity, 0) = ?11 AND created_at > ?6 AND checkout_url IS NOT NULL ORDER BY created_at DESC LIMIT 1")
    .bind(row.id, want.kind, amount, want.kind === "card" ? want.tier : "", want.kind === "pdf" || want.kind === "print" ? want.size : "", now - 30 * MINUTE, want.kind === "print" ? JSON.stringify(want.delivery) : "", proof ?? "", mode, testMode, want.kind === "print" ? want.quantity : 0).first<PaymentRow>();
  if (same) return c.json({ payment: paymentView(same), checkoutUrl: same.checkout_url });

  const p: PaymentRow = {
    id: crypto.randomUUID(), card_id: row.id, user_id: user.id, kind: want.kind, tier: want.kind === "card" ? want.tier : null, size: want.kind === "pdf" || want.kind === "print" ? want.size : null,
    quantity: want.kind === "print" ? want.quantity : null, delivery_json: want.kind === "print" ? JSON.stringify(want.delivery) : null, tracking: null,
    amount_sen: amount, currency: "MYR", status: "pending", provider: mode, provider_id: null, checkout_url: null, fake_result: null,
    proof_json: proof, proof_state: "preparing", amendments: 0, test_mode: testMode,
    created_at: now, paid_at: null, file_key: null, delivered_at: null
  };
  await db.prepare("INSERT INTO payments (id, card_id, user_id, kind, tier, size, quantity, delivery_json, amount_sen, provider, created_at, proof_json, test_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(p.id, p.card_id, p.user_id, p.kind, p.tier, p.size, p.quantity, p.delivery_json, p.amount_sen, p.provider, now, proof, testMode).run();

  const origin = siteOrigin(c);
  let providerId: string, checkoutUrl: string;
  if (mode === "fake") {
    providerId = `fake_${p.id}`;
    checkoutUrl = `${origin}/api/payments/fake/${p.id}`;
  } else {
    try {
      const made = await createPurchase(c.env, {
        email: user.email, product: productName(p, row.slug), amountSen: p.amount_sen, reference: p.id,
        successRedirect: returnUrl(origin, p, "ok"), failureRedirect: returnUrl(origin, p, "fail"), cancelRedirect: returnUrl(origin, p, "cancel"),
        callback: reachable(origin) ? `${origin}/api/payments/chip/callback` : undefined
      });
      providerId = made.id; checkoutUrl = made.checkoutUrl;
    } catch (e) {
      await db.prepare("UPDATE payments SET status = 'failed' WHERE id = ?").bind(p.id).run();
      if (e instanceof PaymentUnavailable) return c.json({ error: "payment_unavailable" }, 503);
      throw e;
    }
  }
  await db.prepare("UPDATE payments SET provider_id = ?1, checkout_url = ?2 WHERE id = ?3").bind(providerId, checkoutUrl, p.id).run();
  return c.json({ payment: paymentView({ ...p, provider_id: providerId, checkout_url: checkoutUrl }), checkoutUrl }, 201);
});

/** One payment, asked about again if it is still pending (the page the customer returns to polls this). */
cardPaymentRoutes.get("/:id/payments/:pid", async (c) => {
  const db = c.env.DB;
  const row = await ownedCard(db, c.get("user"), c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  let p = await db.prepare("SELECT * FROM payments WHERE id = ? AND card_id = ?").bind(c.req.param("pid"), row.id).first<PaymentRow>();
  if (!p) return c.json({ error: "not_found" }, 404);
  try { p = await settle(c.env, p, c.get("now")); } catch (e) { console.error("settle failed", e); }
  const card = await db.prepare("SELECT tier, status, slug FROM cards WHERE id = ?").bind(row.id).first<{ tier: string; status: string; slug: string }>();
  return c.json({ payment: paymentView(p), card });
});

/** The finished PDF, for its owner. */
cardPaymentRoutes.get("/:id/payments/:pid/pdf", async (c) => {
  const db = c.env.DB;
  const row = await ownedCard(db, c.get("user"), c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  const p = await db.prepare("SELECT * FROM payments WHERE id = ? AND card_id = ? AND kind = 'pdf' AND status = 'paid'").bind(c.req.param("pid"), row.id).first<PaymentRow>();
  if (!p?.file_key) return c.json({ error: "not_found" }, 404);
  const obj = await c.env.MEDIA.get(p.file_key);
  if (!obj) return c.json({ error: "not_found" }, 404);
  return new Response(obj.body, { headers: {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="kad-${row.slug}-${p.size}.pdf"`,
    "Cache-Control": "private, no-store"
  } });
});

/** The finished video, for its owner. */
cardPaymentRoutes.get("/:id/payments/:pid/video", async (c) => {
  const db = c.env.DB;
  const row = await ownedCard(db, c.get("user"), c.req.param("id"));
  if (!row) return c.json({ error: "not_found" }, 404);
  const p = await db.prepare("SELECT * FROM payments WHERE id = ? AND card_id = ? AND kind = 'video' AND status = 'paid'").bind(c.req.param("pid"), row.id).first<PaymentRow>();
  if (!p?.file_key) return c.json({ error: "not_found" }, 404);
  const obj = await c.env.MEDIA.get(p.file_key);
  if (!obj) return c.json({ error: "not_found" }, 404);
  return new Response(obj.body, { headers: {
    "Content-Type": "video/mp4",
    "Content-Length": String(obj.size),
    "Content-Disposition": `attachment; filename="video-${row.slug}.mp4"`,
    "Cache-Control": "private, no-store"
  } });
});

// ---------- the gateway's side (mounted on /api/payments; no session)
export const paymentRoutes = new Hono<AppEnv>();

/** CHIP's success callback. Its body only says which purchase: the purchase itself is read back from CHIP before anything changes. */
paymentRoutes.post("/chip/callback", async (c) => {
  const body: any = await c.req.json().catch(() => null);
  const id = typeof body?.id === "string" ? body.id : "";
  if (!id) return c.json({ ok: true });
  const p = await c.env.DB.prepare("SELECT * FROM payments WHERE provider_id = ? AND provider = 'chip'").bind(id).first<PaymentRow>();
  if (p) {
    try { await settle(c.env, p, c.get("now")); } catch (e) { console.error("callback settle failed", e); return c.json({ error: "retry" }, 502); }   // CHIP tries again
  }
  return c.json({ ok: true });
});

// The pretend payment page (PAYMENT_MODE=fake, local development): pay, fail or cancel, then back to the card like CHIP would send you.
const page = (title: string, inner: string) => `<!doctype html><html lang="ms"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#f4f4f5;font:15px/1.5 system-ui,sans-serif;color:#111}
main{width:min(420px,92vw);background:#fff;border-radius:20px;padding:28px;box-shadow:0 10px 40px -20px #0004}
h1{font-size:20px;margin:0 0 4px}p{margin:0 0 16px;color:#555}.amt{font-size:32px;font-weight:700;margin:8px 0 18px;color:#111}
.tag{display:inline-block;padding:3px 9px;border-radius:99px;background:#fff3cd;color:#7a5b00;font-size:12px;font-weight:600;margin-bottom:12px}
button{width:100%;padding:13px;border:0;border-radius:12px;font:600 15px system-ui;margin-top:8px;cursor:pointer}.pay{background:#111;color:#fff}.alt{background:#eee}</style><main>${inner}</main></html>`;

paymentRoutes.get("/fake/:pid", async (c) => {
  if (paymentMode(c.env) !== "fake") return c.json({ error: "not_found" }, 404);
  const p = await c.env.DB.prepare("SELECT p.*, c.slug FROM payments p JOIN cards c ON c.id = p.card_id WHERE p.id = ? AND p.provider = 'fake'").bind(c.req.param("pid")).first<PaymentRow & { slug: string }>();
  if (!p) return c.json({ error: "not_found" }, 404);
  const form = (result: string, label: string, cls: string) => `<form method="post"><input type="hidden" name="result" value="${result}"><button class="${cls}">${label}</button></form>`;
  return c.html(page("Pembayaran ujian", `<span class="tag">Mod ujian: tiada wang sebenar</span><h1>CHIP (pura-pura)</h1><p>${productName(p, p.slug)}</p>
<div class="amt">RM${(p.amount_sen / 100).toFixed(2)}</div>${form("paid", "Bayar", "pay")}${form("fail", "Gagal", "alt")}${form("cancel", "Batal", "alt")}`));
});

paymentRoutes.post("/fake/:pid", async (c) => {
  if (paymentMode(c.env) !== "fake") return c.json({ error: "not_found" }, 404);
  const p = await c.env.DB.prepare("SELECT * FROM payments WHERE id = ? AND provider = 'fake' AND status = 'pending'").bind(c.req.param("pid")).first<PaymentRow>();
  if (!p) return c.json({ error: "not_found" }, 404);
  const form = await c.req.parseBody();
  const result = ["paid", "fail", "cancel"].includes(String(form.result)) ? String(form.result) : "cancel";
  await c.env.DB.prepare("UPDATE payments SET fake_result = ? WHERE id = ?").bind(result, p.id).run();
  return c.redirect(returnUrl(siteOrigin(c), p, result === "paid" ? "ok" : result), 303);
});

// ---------- staff (mounted on /api/admin)
export const adminPaymentRoutes = new Hono<AppEnv>();
adminPaymentRoutes.use("/payments/*", requireUser, requireAdmin);
adminPaymentRoutes.use("/payments", requireUser, requireAdmin);

/** Every payment, newest first; ?kind=pdf&open=1 lists the paid PDFs still to deliver. */
adminPaymentRoutes.get("/payments", async (c) => {
  const kind = c.req.query("kind");
  const open = c.req.query("open") === "1";
  const where = [kind === "pdf" || kind === "card" || kind === "print" || kind === "video" ? `p.kind = '${kind}'` : "1 = 1", open ? "p.status = 'paid' AND p.delivered_at IS NULL" : "1 = 1"].join(" AND ");
  const rows = (await c.env.DB.prepare(
    `SELECT p.*, c.slug, c.draft_json, u.email FROM payments p JOIN cards c ON c.id = p.card_id JOIN users u ON u.id = p.user_id WHERE ${where} ORDER BY p.created_at DESC LIMIT 200`)
    .all<PaymentRow & { slug: string; draft_json: string; email: string }>()).results;
  return c.json({ payments: rows.map((p) => {
    let names = "";
    const proof = p.proof_json ? JSON.parse(p.proof_json) : null;
    try { const d = proof || JSON.parse(p.draft_json); names = [d?.couple?.groom?.short, d?.couple?.bride?.short].filter(Boolean).join(" & "); } catch { /* not readable */ }
    return { ...paymentView(p), delivery: null, checkoutUrl: null, hasProof: !!proof, cardId: p.card_id, slug: p.slug, names, email: maskEmail(p.email), provider: p.provider };
  }) });
});

// Staff record the WhatsApp exchange. Compare the round and state atomically to reject stale clicks.
adminPaymentRoutes.post("/payments/:pid/proof", async (c) => {
  const body = await readJson(c, v.strictObject({
    action: v.picklist(["sent", "amend", "approve"]), round: v.pipe(v.number(), v.integer(), v.minValue(0), v.maxValue(3))
  }));
  if (!body) return c.json({ error: "invalid_input" }, 400);
  const next = { sent: "sent", amend: "preparing", approve: "approved" }[body.action];
  const now = c.get("now");
  // The delivery clock pauses while the customer has the draft: note when it went, and on their answer add the working days they took.
  const cur = await c.env.DB.prepare("SELECT proof_sent_at FROM payments WHERE id = ?").bind(c.req.param("pid")).first<{ proof_sent_at: number | null }>();
  const waited = body.action !== "sent" && cur?.proof_sent_at ? workingDaysBetween(cur.proof_sent_at, now) : 0;
  const result = await c.env.DB.prepare(`UPDATE payments SET proof_state = ?1, amendments = amendments + ?2,
    delivered_at = CASE WHEN kind = 'pdf' AND ?1 = 'approved' THEN ?3 ELSE delivered_at END,
    proof_sent_at = CASE WHEN ?1 = 'sent' THEN ?3 ELSE NULL END, proof_wait_days = proof_wait_days + ?7
    WHERE id = ?4 AND kind IN ('pdf','print','video') AND status = 'paid' AND delivered_at IS NULL
    AND proof_state = ?5 AND amendments = ?6 AND amendments + ?2 <= 3`)
    .bind(next, Number(body.action === "amend"), now, c.req.param("pid"),
      body.action === "sent" ? "preparing" : "sent", body.round, waited).run();
  if (!result.meta.changes) return c.json({ error: "proof_conflict" }, 409);
  return c.json({ ok: true });
});

/** Uploads the finished PDF of a paid PDF order (the request body is the file). The customer can download it at once. */
adminPaymentRoutes.put("/payments/:pid/pdf", async (c) => {
  const db = c.env.DB;
  const p = await db.prepare("SELECT * FROM payments WHERE id = ? AND kind = 'pdf' AND status = 'paid'").bind(c.req.param("pid")).first<PaymentRow>();
  if (!p) return c.json({ error: "not_found" }, 404);
  const length = Number(c.req.header("Content-Length") || 0);
  if (length > MAX_PDF_BYTES) return c.json({ error: "too_large" }, 413);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength > MAX_PDF_BYTES) return c.json({ error: "too_large" }, 413);
  if (bytes.byteLength < 5 || String.fromCharCode(...bytes.slice(0, 5)) !== "%PDF-") return c.json({ error: "not_pdf" }, 415);
  if (p.proof_json && p.proof_state !== "approved") return c.json({ error: "approval_required" }, 409);
  const key = `pdf/${p.card_id}/${p.id}.pdf`;
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: "application/pdf" } });
  await db.prepare("UPDATE payments SET file_key = ?1, delivered_at = ?2 WHERE id = ?3").bind(key, c.get("now"), p.id).run();
  return c.json({ ok: true });
});

/** Uploads the finished video of a paid video order, once the customer approved the draft (the request body is the MP4). */
adminPaymentRoutes.put("/payments/:pid/video", async (c) => {
  const db = c.env.DB;
  const p = await db.prepare("SELECT * FROM payments WHERE id = ? AND kind = 'video' AND status = 'paid'").bind(c.req.param("pid")).first<PaymentRow>();
  if (!p) return c.json({ error: "not_found" }, 404);
  if (p.proof_state !== "approved") return c.json({ error: "approval_required" }, 409);
  const length = Number(c.req.header("Content-Length") || 0);
  if (length > MAX_VIDEO_BYTES) return c.json({ error: "too_large" }, 413);
  const bytes = new Uint8Array(await c.req.arrayBuffer());
  if (bytes.byteLength > MAX_VIDEO_BYTES) return c.json({ error: "too_large" }, 413);
  if (bytes.byteLength < 12 || String.fromCharCode(...bytes.slice(4, 8)) !== "ftyp") return c.json({ error: "not_mp4" }, 415);   // an MP4 starts with its ftyp box
  const key = `video/${p.card_id}/${p.id}.mp4`;
  await c.env.MEDIA.put(key, bytes, { httpMetadata: { contentType: "video/mp4" } });
  await db.prepare("UPDATE payments SET file_key = ?1, delivered_at = ?2 WHERE id = ?3").bind(key, c.get("now"), p.id).run();
  return c.json({ ok: true });
});

/** Printed cards posted: the tracking number (optional), and the order counts as sent. The customer sees it on their card's page. */
adminPaymentRoutes.post("/payments/:pid/posted", async (c) => {
  const body = await readJson(c, v.strictObject({ tracking: v.optional(v.pipe(v.string(), v.trim(), v.maxLength(60))) }));
  if (!body) return c.json({ error: "invalid_input" }, 400);
  const r = await c.env.DB.prepare("UPDATE payments SET tracking = ?1, delivered_at = ?2 WHERE id = ?3 AND kind = 'print' AND status = 'paid' AND proof_state = 'approved'")
    .bind(body.tracking || null, c.get("now"), c.req.param("pid")).run();
  if (!r.meta.changes) return c.json({ error: "approval_required" }, 409);
  return c.json({ ok: true });
});

// Only an explicit staff action on one paid order returns fulfilment details.
adminPaymentRoutes.post("/payments/:pid/details", recentAdmin, async (c) => {
  const row = await c.env.DB.prepare("SELECT * FROM payments WHERE id = ? AND status = 'paid' AND kind IN ('pdf','print','video')")
    .bind(c.req.param("pid")).first<PaymentRow>();
  if (!row) return c.json({ error: "not_found" }, 404);
  return c.json({ proof: row.proof_json ? JSON.parse(row.proof_json) : null, delivery: paymentView(row).delivery });
});
