// The staff dashboard (/app/admin, Ringkasan and Analitik): sign-ups, cards and sales over a period (7, 30 or 90 days, or all time), and the work waiting.
// Days are Malaysian days (UTC+8). Test payments (test_mode = 1, the fake provider or CHIP's test mode) are never counted: not as sales, not as checkouts.
import { DELIVERY } from "../../../shared/print-prices.js";
import { parseDraft, type CardRow } from "./cards";
import { REAL_PAID, progressOf, workingDaysBetween } from "./admin-work";

const DAY = 86_400_000;
const MYT = 8 * 3_600_000;
export const STATS_DAYS = 30;
export type Period = 7 | 30 | 90 | "all";
export const parsePeriod = (s: string | undefined): Period => (s === "7" ? 7 : s === "90" ? 90 : s === "all" ? "all" : 30);

/** The Malaysian calendar day of a timestamp, as YYYY-MM-DD. */
export const mytDay = (ms: number) => new Date(ms + MYT).toISOString().slice(0, 10);
const mytMonth = (ms: number) => mytDay(ms).slice(0, 7);
/** 00:00 Malaysian time on the first of the month YYYY-MM, plus `add` months. */
const monthStart = (ym: string, add = 0) => { const [y, m] = ym.split("-").map(Number); return Date.UTC(y, m - 1 + add, 1) - MYT; };

type Row = Record<string, number | string | null>;
const all = async (db: D1Database, sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).all<Row>()).results ?? [];
const one = async (db: D1Database, sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).first<Row>()) ?? {};
const n = (v: unknown) => Number(v ?? 0);

const JOURNEY_COMPLETE_CAP = 3000;   // drafts checked for "details complete" (the kit's verdict, read in the Worker); the rest count as not complete

export async function adminStats(db: D1Database, now = Date.now(), period: Period = 30) {
  // The window starts at Malaysian midnight, so every bucket is a whole day (or a whole month for all time).
  const today = Date.parse(mytDay(now) + "T00:00:00Z") - MYT;
  let since: number, labels: string[], bucket: "day" | "month" = "day";
  if (period === "all") {
    const first = n((await one(db, `SELECT MIN(x) AS x FROM (SELECT MIN(created_at) AS x FROM users WHERE role = 'customer' UNION ALL SELECT MIN(created_at) FROM cards
      UNION ALL SELECT MIN(paid_at) FROM payments WHERE status = 'paid' AND test_mode = 0)`)).x) || now;
    if (now - first <= 90 * DAY) {
      since = Math.min(today, Date.parse(mytDay(first) + "T00:00:00Z") - MYT);
      labels = Array.from({ length: Math.round((today - since) / DAY) + 1 }, (_, i) => mytDay(since + i * DAY + MYT / 2));
    } else {
      bucket = "month";
      const from = mytMonth(Math.max(first, now - 5 * 365 * DAY)), to = mytMonth(now);
      since = monthStart(from);
      labels = [];
      for (let i = 0; labels.at(-1) !== to && i < 61; i++) labels.push(mytMonth(monthStart(from, i)));
    }
    since = Math.min(since, first);   // all time: nothing is left out of the totals
  } else {
    since = today - (period - 1) * DAY;
    labels = Array.from({ length: period }, (_, i) => mytDay(since + i * DAY + MYT / 2));
  }
  const fmt = bucket === "day" ? "%Y-%m-%d" : "%Y-%m";
  const key = `strftime('${fmt}', (x + ${MYT}) / 1000, 'unixepoch')`;
  const series = (sql: string) => all(db, sql.replaceAll("{day}", key), since);
  const thisMonth = mytMonth(now);
  const lastEventMonth = mytMonth(monthStart(thisMonth, 11));

  const [signups, created, published, sales, totals, products, revenue, queue, guests, tiers, outcomes, designs, langs, months, liveGuests, deliveries] = await Promise.all([
    series("SELECT {day} AS day, COUNT(*) AS n FROM (SELECT created_at AS x FROM users WHERE role = 'customer' AND created_at >= ?1) GROUP BY day"),
    series("SELECT {day} AS day, COUNT(*) AS n FROM (SELECT created_at AS x FROM cards WHERE created_at >= ?1) GROUP BY day"),
    series("SELECT {day} AS day, COUNT(*) AS n FROM (SELECT published_at AS x FROM cards WHERE published_at >= ?1) GROUP BY day"),
    series("SELECT {day} AS day, kind, COUNT(*) AS n, SUM(amount_sen) AS sen FROM (SELECT paid_at AS x, kind, amount_sen FROM payments WHERE status = 'paid' AND test_mode = 0 AND paid_at >= ?1) GROUP BY day, kind"),
    one(db, `SELECT (SELECT COUNT(*) FROM users WHERE role = 'customer') AS users,
      (SELECT COUNT(*) FROM cards WHERE status != 'archived') AS cards,
      (SELECT COUNT(*) FROM cards WHERE status = 'live') AS live`),
    // a printed product's card stays a draft when its order is paid, so "paid" is read from its payments (test payments aside)
    all(db, `SELECT product, status, CASE WHEN ${REAL_PAID("cards")} THEN 1 ELSE 0 END AS paid, COUNT(*) AS n FROM cards WHERE created_at >= ?1 GROUP BY product, status, paid`, since),
    one(db, `SELECT COALESCE(SUM(CASE WHEN paid_at >= ?1 THEN amount_sen END), 0) AS window, COALESCE(SUM(CASE WHEN paid_at >= ?2 THEN amount_sen END), 0) AS today,
      COUNT(CASE WHEN paid_at >= ?1 THEN 1 END) AS windowOrders, COALESCE(SUM(amount_sen), 0) AS ever, COUNT(*) AS orders FROM payments WHERE status = 'paid' AND test_mode = 0`, since, today),
    one(db, `SELECT
      (SELECT COUNT(*) FROM payments WHERE status = 'paid' AND kind IN ('pdf','print','video') AND proof_state = 'preparing') AS draftToSend,
      (SELECT COUNT(*) FROM payments WHERE status = 'paid' AND kind IN ('pdf','print','video') AND proof_state = 'sent') AS withCustomer,
      (SELECT COUNT(*) FROM payments WHERE status = 'paid' AND kind = 'pdf' AND proof_state = 'approved' AND delivered_at IS NULL) AS pdfToUpload,
      (SELECT COUNT(*) FROM payments WHERE status = 'paid' AND kind = 'print' AND proof_state = 'approved' AND delivered_at IS NULL) AS printToPost,
      (SELECT COUNT(*) FROM payments WHERE status = 'paid' AND kind = 'video' AND proof_state = 'approved' AND delivered_at IS NULL) AS videoToUpload,
      (SELECT COUNT(*) FROM custom_requests WHERE status = 'new') AS requests,
      (SELECT COUNT(*) FROM cards WHERE status = 'paid' AND product = 'digital') AS paidNotLive`),
    one(db, `SELECT (SELECT COUNT(*) FROM rsvps WHERE created_at >= ?1) AS rsvps, (SELECT COUNT(*) FROM wishes WHERE created_at >= ?1) AS wishes`, since),
    // the website card's packages (an upgrade from Asas to Premium counts as Premium)
    all(db, "SELECT tier, COUNT(*) AS n, SUM(amount_sen) AS sen FROM payments WHERE status = 'paid' AND test_mode = 0 AND kind = 'card' AND paid_at >= ?1 GROUP BY tier", since),
    // every checkout opened in the period and how it ended
    all(db, "SELECT kind, status, COUNT(*) AS n, SUM(amount_sen) AS sen FROM payments WHERE test_mode = 0 AND created_at >= ?1 GROUP BY kind, status", since),
    all(db, `SELECT json_extract(draft_json, '$.theme') AS theme, COUNT(*) AS created, SUM(CASE WHEN ${REAL_PAID("cards")} THEN 1 ELSE 0 END) AS paid
      FROM cards WHERE created_at >= ?1 AND json_valid(draft_json) AND json_extract(draft_json, '$.theme') IS NOT NULL GROUP BY theme ORDER BY created DESC, paid DESC LIMIT 12`, since),
    all(db, "SELECT COALESCE(locale, lang) AS lang, COUNT(*) AS n FROM cards WHERE created_at >= ?1 GROUP BY 1 ORDER BY n DESC", since),
    // the weddings ahead: every card not removed, by the Malaysian month of its event (the next 12 months)
    all(db, `SELECT m, COUNT(*) AS n, SUM(paid) AS paid FROM (SELECT strftime('%Y-%m', julianday(json_extract(draft_json, '$.date.start')), '+8 hours') AS m,
      CASE WHEN ${REAL_PAID("cards")} THEN 1 ELSE 0 END AS paid FROM cards WHERE status != 'archived' AND json_valid(draft_json)) WHERE m >= ?1 AND m <= ?2 GROUP BY m ORDER BY m`, thisMonth, lastEventMonth),
    one(db, `SELECT (SELECT COUNT(*) FROM cards WHERE status = 'live') AS live,
      (SELECT COUNT(*) FROM rsvps r JOIN cards c ON c.id = r.card_id WHERE c.status = 'live') AS rsvps,
      (SELECT COALESCE(SUM(r.guests), 0) FROM rsvps r JOIN cards c ON c.id = r.card_id WHERE c.status = 'live' AND r.attendance = 'Hadir') AS guests,
      (SELECT COUNT(*) FROM rsvps r JOIN cards c ON c.id = r.card_id WHERE c.status = 'live' AND r.attendance = 'Tidak Hadir') AS declined,
      (SELECT COUNT(*) FROM wishes w JOIN cards c ON c.id = w.card_id WHERE c.status = 'live') AS wishes,
      (SELECT COUNT(*) FROM gift_claims g JOIN cards c ON c.id = g.card_id WHERE c.status = 'live') AS gifts`),
    all(db, `SELECT kind, paid_at, delivered_at, proof_wait_days FROM payments WHERE status = 'paid' AND test_mode = 0 AND kind IN ('pdf','print','video')
      AND delivered_at >= ?1 AND paid_at IS NOT NULL ORDER BY delivered_at DESC LIMIT 5000`, since)
  ]);

  // Every bucket of the window, oldest first, with zeros where nothing happened.
  const days = labels;
  const byDay = (rows: Row[]) => { const m = new Map(rows.map((r) => [String(r.day), n(r.n)])); return days.map((d) => m.get(d) ?? 0); };
  const sale = (kind?: string) => {
    const m = new Map<string, { n: number; sen: number }>();
    for (const r of sales) if (!kind || r.kind === kind) { const k = String(r.day), o = m.get(k) ?? { n: 0, sen: 0 }; o.n += n(r.n); o.sen += n(r.sen); m.set(k, o); }
    return days.map((d) => m.get(d) ?? { n: 0, sen: 0 });
  };
  // Where the cards made in the window are now, per product: still a draft, paid, or live.
  const funnel: Record<string, { created: number; paid: number; live: number }> = { digital: { created: 0, paid: 0, live: 0 }, pdf: { created: 0, paid: 0, live: 0 }, print: { created: 0, paid: 0, live: 0 }, video: { created: 0, paid: 0, live: 0 } };
  for (const r of products) {
    const f = funnel[String(r.product ?? "digital")] ?? funnel.digital;
    f.created += n(r.n);
    if (n(r.paid)) f.paid += n(r.n);
    if (r.status === "live") f.live += n(r.n);
  }
  const allSales = sale();
  const windowOrders = n(revenue.windowOrders);

  // Payment outcomes: paid, failed (failed or cancelled at the gateway), and still pending (left on the payment page, abandoned).
  const pay = { paid: 0, failed: 0, pending: 0, paidSen: 0, byKind: {} as Record<string, { paid: number; failed: number; pending: number }> };
  for (const r of outcomes) {
    const k = r.status === "paid" ? "paid" : r.status === "pending" ? "pending" : "failed";
    pay[k] += n(r.n);
    if (k === "paid") pay.paidSen += n(r.sen);
    const b = (pay.byKind[String(r.kind)] ??= { paid: 0, failed: 0, pending: 0 });
    b[k] += n(r.n);
  }

  // Delivery: working days from payment to delivery (the PDF sent, the video uploaded, the cards posted), against the promise.
  const delivery = Object.fromEntries((["pdf", "video", "print"] as const).map((k) => {
    const list = deliveries.filter((r) => r.kind === k).map((r) => Math.max(0, workingDaysBetween(n(r.paid_at), n(r.delivered_at)) - n(r.proof_wait_days)));
    const onTime = list.filter((d) => d <= DELIVERY[k].max).length;
    return [k, { n: list.length, avgDays: list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10 : null,
      onTimePct: list.length ? Math.round((onTime / list.length) * 100) : null, max: DELIVERY[k].max, min: DELIVERY[k].min }];
  }));

  return {
    period, bucket, days, from: days[0], to: days[days.length - 1], since,
    series: { signups: byDay(signups), cards: byDay(created), published: byDay(published), orders: allSales.map((x) => x.n), revenueSen: allSales.map((x) => x.sen) },
    sales: Object.fromEntries((["card", "pdf", "print", "video"] as const).map((k) => { const s = sale(k); return [k, { orders: s.reduce((a, x) => a + x.n, 0), sen: s.reduce((a, x) => a + x.sen, 0) }]; })),
    tiers: Object.fromEntries(["basic", "full"].map((t) => { const r = tiers.find((x) => x.tier === t); return [t, { orders: n(r?.n), sen: n(r?.sen) }]; })),
    totals: { users: n(totals.users), cards: n(totals.cards), live: n(totals.live), orders: n(revenue.orders), revenueSen: n(revenue.ever), windowSen: n(revenue.window), todaySen: n(revenue.today),
      windowOrders, aovSen: windowOrders ? Math.round(n(revenue.window) / windowOrders) : 0,
      signups: byDay(signups).reduce((a, b) => a + b, 0), created: byDay(created).reduce((a, b) => a + b, 0), published: byDay(published).reduce((a, b) => a + b, 0) },
    funnel,
    journey: await journey(db, since),
    payments: { ...pay, total: pay.paid + pay.failed + pay.pending, successPct: pay.paid + pay.failed + pay.pending ? Math.round((pay.paid / (pay.paid + pay.failed + pay.pending)) * 100) : null },
    designs: designs.map((r) => ({ theme: String(r.theme), created: n(r.created), paid: n(r.paid) })),
    languages: langs.map((r) => ({ lang: String(r.lang ?? "ms"), n: n(r.n) })),
    events: Array.from({ length: 12 }, (_, i) => { const m = mytMonth(monthStart(thisMonth, i)); const r = months.find((x) => x.m === m); return { month: m, n: n(r?.n), paid: n(r?.paid) }; }),
    delivery,
    queue: Object.fromEntries(Object.entries(queue).map(([k, v]) => [k, n(v)])),
    guests: { rsvps: n(guests.rsvps), wishes: n(guests.wishes) },
    liveGuests: Object.fromEntries(Object.entries(liveGuests).map(([k, v]) => [k, n(v)]))
  };
}

/**
 * The path of the people who signed up in the period: sign-up, a card made, its details complete, a preview, a checkout opened, paid, published.
 * Each person counts at the furthest step any of their cards reached, and a later step includes the earlier ones (a card removed after its
 * event has lost its draft, but its payment still shows it went that far).
 */
async function journey(db: D1Database, since: number) {
  const rows = await all(db, `SELECT u.id AS uid, c.id AS card, c.status, c.product,
      CASE WHEN c.preview_token IS NOT NULL THEN 1 ELSE 0 END AS previewed,
      CASE WHEN EXISTS (SELECT 1 FROM payments p WHERE p.card_id = c.id AND p.test_mode = 0) THEN 1 ELSE 0 END AS checkout,
      CASE WHEN c.id IS NOT NULL AND ${REAL_PAID("c")} THEN 1 ELSE 0 END AS paid,
      CASE WHEN c.status = 'live' OR c.published_at IS NOT NULL THEN 1 ELSE 0 END AS live
    FROM users u LEFT JOIN cards c ON c.owner_user_id = u.id WHERE u.role = 'customer' AND u.created_at >= ?1`, since);
  const stage = new Map<string, number>();   // 1 signed up, 2 card, 3 complete, 4 preview, 5 checkout, 6 paid, 7 published
  const unsure: string[] = [];
  for (const r of rows) {
    const uid = String(r.uid);
    let s = 1;
    if (r.card) s = r.paid && r.live ? 7 : r.paid ? 6 : r.checkout ? 5 : r.previewed ? 4 : 2;
    if (s === 2 && r.status !== "archived") unsure.push(String(r.card));
    stage.set(uid, Math.max(stage.get(uid) ?? 0, s));
  }
  // "Details complete" needs the kit's verdict on the draft, read here for the cards that went no further (at most JOURNEY_COMPLETE_CAP).
  const check = unsure.slice(0, JOURNEY_COMPLETE_CAP);
  for (let i = 0; i < check.length; i += 200) {
    const ids = JSON.stringify(check.slice(i, i + 200));
    const [cards, assets] = await Promise.all([
      all(db, "SELECT * FROM cards WHERE id IN (SELECT value FROM json_each(?1))", ids),
      all(db, "SELECT card_id, path FROM card_assets WHERE card_id IN (SELECT value FROM json_each(?1))", ids)
    ]);
    for (const c of cards as unknown as CardRow[]) {
      const files = assets.filter((a) => a.card_id === c.id).map((a) => ({ path: String(a.path) }));
      if (progressOf(c, parseDraft(c), files).complete) stage.set(c.owner_user_id, Math.max(stage.get(c.owner_user_id) ?? 0, 3));
    }
  }
  const at = (k: number) => [...stage.values()].filter((s) => s >= k).length;
  return { signups: at(1), created: at(2), complete: at(3), preview: at(4), checkout: at(5), paid: at(6), published: at(7), checked: check.length, unchecked: unsure.length - check.length };
}
