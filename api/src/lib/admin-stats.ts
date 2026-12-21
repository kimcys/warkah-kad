// The staff dashboard (/app/admin, Ringkasan): sign-ups, cards and sales over the last 30 days, and the work waiting.
// Days are Malaysian days (UTC+8). Test payments (test_mode = 1, the fake provider) are never counted as sales.
const DAY = 86_400_000;
const MYT = 8 * 3_600_000;
export const STATS_DAYS = 30;

/** The Malaysian calendar day of a timestamp, as YYYY-MM-DD. */
export const mytDay = (ms: number) => new Date(ms + MYT).toISOString().slice(0, 10);

type Row = Record<string, number | string | null>;
const all = async (db: D1Database, sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).all<Row>()).results ?? [];
const one = async (db: D1Database, sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).first<Row>()) ?? {};
const n = (v: unknown) => Number(v ?? 0);

export async function adminStats(db: D1Database, now = Date.now()) {
  // The first day of the window, at Malaysian midnight, so every bucket is a whole day.
  const today = Date.parse(mytDay(now) + "T00:00:00Z") - MYT;
  const since = today - (STATS_DAYS - 1) * DAY;
  const bucket = `strftime('%Y-%m-%d', (x + ${MYT}) / 1000, 'unixepoch')`;
  const series = (sql: string) => all(db, sql.replaceAll("{day}", bucket), since);

  const [signups, created, published, sales, totals, products, revenue, queue, guests] = await Promise.all([
    series("SELECT {day} AS day, COUNT(*) AS n FROM (SELECT created_at AS x FROM users WHERE role = 'customer' AND created_at >= ?1) GROUP BY day"),
    series("SELECT {day} AS day, COUNT(*) AS n FROM (SELECT created_at AS x FROM cards WHERE created_at >= ?1) GROUP BY day"),
    series("SELECT {day} AS day, COUNT(*) AS n FROM (SELECT published_at AS x FROM cards WHERE published_at >= ?1) GROUP BY day"),
    series("SELECT {day} AS day, kind, COUNT(*) AS n, SUM(amount_sen) AS sen FROM (SELECT paid_at AS x, kind, amount_sen FROM payments WHERE status = 'paid' AND test_mode = 0 AND paid_at >= ?1) GROUP BY day, kind"),
    one(db, `SELECT (SELECT COUNT(*) FROM users WHERE role = 'customer') AS users,
      (SELECT COUNT(*) FROM cards WHERE status != 'archived') AS cards,
      (SELECT COUNT(*) FROM cards WHERE status = 'live') AS live`),
    all(db, "SELECT product, status, COUNT(*) AS n FROM cards WHERE created_at >= ?1 GROUP BY product, status", since),
    one(db, `SELECT COALESCE(SUM(CASE WHEN paid_at >= ?1 THEN amount_sen END), 0) AS window, COALESCE(SUM(CASE WHEN paid_at >= ?2 THEN amount_sen END), 0) AS today,
      COALESCE(SUM(amount_sen), 0) AS ever, COUNT(*) AS orders FROM payments WHERE status = 'paid' AND test_mode = 0`, since, today),
    one(db, `SELECT
      (SELECT COUNT(*) FROM payments WHERE status = 'paid' AND kind IN ('pdf','print','video') AND proof_state = 'preparing') AS draftToSend,
      (SELECT COUNT(*) FROM payments WHERE status = 'paid' AND kind IN ('pdf','print','video') AND proof_state = 'sent') AS withCustomer,
      (SELECT COUNT(*) FROM payments WHERE status = 'paid' AND kind = 'pdf' AND proof_state = 'approved' AND delivered_at IS NULL) AS pdfToUpload,
      (SELECT COUNT(*) FROM payments WHERE status = 'paid' AND kind = 'print' AND proof_state = 'approved' AND delivered_at IS NULL) AS printToPost,
      (SELECT COUNT(*) FROM payments WHERE status = 'paid' AND kind = 'video' AND proof_state = 'approved' AND delivered_at IS NULL) AS videoToUpload,
      (SELECT COUNT(*) FROM custom_requests WHERE status = 'new') AS requests,
      (SELECT COUNT(*) FROM cards WHERE status = 'paid' AND product = 'digital') AS paidNotLive`),
    one(db, `SELECT (SELECT COUNT(*) FROM rsvps WHERE created_at >= ?1) AS rsvps, (SELECT COUNT(*) FROM wishes WHERE created_at >= ?1) AS wishes`, since)
  ]);

  // Every day of the window, oldest first, with zeros where nothing happened.
  const days = Array.from({ length: STATS_DAYS }, (_, i) => mytDay(since + i * DAY + MYT / 2));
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
    if (r.status === "paid" || r.status === "live") f.paid += n(r.n);
    if (r.status === "live") f.live += n(r.n);
  }
  const all30 = sale();
  return {
    days, from: days[0], to: days[days.length - 1],
    series: { signups: byDay(signups), cards: byDay(created), published: byDay(published), orders: all30.map((x) => x.n), revenueSen: all30.map((x) => x.sen) },
    sales: Object.fromEntries((["card", "pdf", "print", "video"] as const).map((k) => { const s = sale(k); return [k, { orders: s.reduce((a, x) => a + x.n, 0), sen: s.reduce((a, x) => a + x.sen, 0) }]; })),
    totals: { users: n(totals.users), cards: n(totals.cards), live: n(totals.live), orders: n(revenue.orders), revenueSen: n(revenue.ever), windowSen: n(revenue.window), todaySen: n(revenue.today),
      signups: byDay(signups).reduce((a, b) => a + b, 0), created: byDay(created).reduce((a, b) => a + b, 0), published: byDay(published).reduce((a, b) => a + b, 0) },
    funnel,
    queue: Object.fromEntries(Object.entries(queue).map(([k, v]) => [k, n(v)])),
    guests: { rsvps: n(guests.rsvps), wishes: n(guests.wishes) }
  };
}
