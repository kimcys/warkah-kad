// The staff screen's work and leads (/app/admin, Kerja and Prospek), read from D1 in a few set queries (never one query per row).
//   adminWork   every paid order still to deliver, oldest first, against the promised time (DELIVERY, in Malaysian working days),
//               and the other things that need a look: Reka Khas requests, payments that failed, failed builds, cards about to be removed.
//   adminLeads  unpaid cards ranked by how likely their owner is to buy: progress (the customer side's own completeness), a preview,
//               a checkout started or failed, recent activity and how soon the event is. Grouped by account, paged.
// Customer details stay as the rest of the staff API keeps them: emails masked, phone numbers and addresses only through the explicit,
// recently re-authenticated reveals (POST /api/admin/payments/:pid/details, POST /api/admin/leads/:uid/contact).
import { TIERS } from "@warkah/card-kit";
import { DELIVERY, PRINT_CARDS } from "../../../shared/print-prices.js";
import { namesOf, parseDraft, removesAt, statusOf, isPrinted, type CardRow } from "./cards";
import { DRAFT_IDLE, REMOVE_AT_SQL } from "./cleanup";
import { PDF_PRICE_SEN, VIDEO_PRICE_SEN, tierPriceSen } from "./payments";
import { maskEmail } from "./security";

const DAY = 86_400_000;
const MYT = 8 * 3_600_000;
const HOUR = 3_600_000;

// ---------- Malaysian working days (Monday to Friday; public holidays are not known here)

const dayIndex = (ms: number) => Math.floor((ms + MYT) / DAY);   // days since 1970-01-01, Malaysian calendar
const isWorkday = (idx: number) => { const wd = (idx + 4) % 7; return wd !== 0 && wd !== 6; };   // 1970-01-01 was a Thursday; 0 = Sunday

/** Working days that have ended since `from`, counting the days after the day of `from` up to and including the day of `to`. */
export function workingDaysBetween(from: number, to: number): number {
  const a = dayIndex(from), b = dayIndex(to);
  let n = 0;
  for (let d = a + 1; d <= b; d++) if (isWorkday(d)) n++;
  return n;
}

/** The Malaysian day (00:00 MYT, as ms) of the n-th working day after `from`. */
export function addWorkingDays(from: number, n: number): number {
  let d = dayIndex(from), left = n;
  while (left > 0) { d++; if (isWorkday(d)) left--; }
  return d * DAY - MYT;
}

export type Due = "overdue" | "soon" | "ok" | "test" | "waiting";
/** Where a paid order stands against its promise: overdue past the last promised day, "soon" on the last two.
 *  Working days spent waiting on the customer's answer to a draft do not count: `waitDays` from earlier rounds,
 *  and, while a draft is with them now, the days since `waitingSince` (the order then shows as "waiting"). */
export function dueState(kind: "pdf" | "print" | "video", paidAt: number, now: number, test = false, waitDays = 0, waitingSince: number | null = null):
    { age: number; due: Due; dueBy: number; min: number; max: number; waitDays: number; paused: boolean } {
  const { min, max } = DELIVERY[kind];
  const paused = waitingSince != null;
  const waiting = waitDays + (paused ? workingDaysBetween(waitingSince, now) : 0);
  const age = Math.max(0, workingDaysBetween(paidAt, now) - waiting);
  const due: Due = test ? "test" : paused ? "waiting" : age > max ? "overdue" : age >= max - 1 ? "soon" : "ok";
  return { age, due, dueBy: addWorkingDays(paidAt, max + waiting), min, max, waitDays: waiting, paused };
}

type Row = Record<string, any>;
const all = async <T = Row>(db: D1Database, sql: string, ...args: unknown[]) => (await db.prepare(sql).bind(...args).all<T>()).results ?? [];
const json = (s: unknown) => { try { return typeof s === "string" && s ? JSON.parse(s) : null; } catch { return null; } };
const last4 = (phone: unknown) => { const d = String(phone ?? "").replace(/\D/g, ""); return d ? "***" + d.slice(-4) : null; };

/** Every card's uploaded file paths, for many cards at once (the kit's completeness counts photos). */
async function assetsByCard(db: D1Database, ids: string[]) {
  const m = new Map<string, { path: string }[]>();
  for (let i = 0; i < ids.length; i += 400) {
    const rows = await all<{ card_id: string; path: string }>(db, "SELECT card_id, path FROM card_assets WHERE card_id IN (SELECT value FROM json_each(?1))", JSON.stringify(ids.slice(i, i + 400)));
    for (const r of rows) { const list = m.get(r.card_id) ?? []; list.push({ path: r.path }); m.set(r.card_id, list); }
  }
  return m;
}

/** The customer side's progress for a card: the kit's completeness, and whether every required detail is in. */
export function progressOf(row: CardRow, draft: Record<string, any>, assets: { path: string }[]) {
  const st = statusOf(row, draft, assets);
  const { done, total } = st.completeness;
  const complete = isPrinted(row.product) ? st.missing.length === 0 && st.problems.length === 0 : st.ready;
  return { pct: total ? Math.round((done / total) * 100) : 0, complete };
}

/** A card paid for real: a real paid payment, or marked paid by staff (status paid or live) without that being a test payment. */
export const REAL_PAID = (c: string) => `(EXISTS (SELECT 1 FROM payments rp WHERE rp.card_id = ${c}.id AND rp.status = 'paid' AND rp.test_mode = 0)
  OR (${c}.status IN ('paid', 'live') AND NOT EXISTS (SELECT 1 FROM payments tp WHERE tp.card_id = ${c}.id AND tp.kind = 'card' AND tp.status = 'paid' AND tp.test_mode = 1)))`;

// ---------- Kerja: the paid work queue and the rest

const STEP = { preparing: "send", sent: "approve" } as const;
/** What staff do next on an order: send the draft, record the answer, then deliver (upload the PDF or video, or post the cards). */
function nextAction(kind: string, proofState: string, hasProof: boolean) {
  if (kind === "pdf" && !hasProof) return "upload";   // an order from before drafts: the PDF is uploaded directly
  if (proofState === "preparing" || proofState === "sent") return STEP[proofState];
  return kind === "print" ? "post" : "upload";
}

export async function adminWork(db: D1Database, now: number) {
  const [orders, websites, requests, problems, failures, removals, idle] = await Promise.all([
    all(db, `SELECT p.id, p.card_id, p.kind, p.size, p.quantity, p.amount_sen, p.paid_at, p.created_at, p.proof_state, p.amendments, p.test_mode, p.proof_sent_at, p.proof_wait_days,
        p.file_key, p.proof_json, p.delivery_json, c.slug, c.status AS card_status, c.draft_json, u.email
      FROM payments p JOIN cards c ON c.id = p.card_id JOIN users u ON u.id = p.user_id
      WHERE p.status = 'paid' AND p.delivered_at IS NULL AND p.kind IN ('pdf', 'print', 'video')
      ORDER BY p.test_mode, COALESCE(p.paid_at, p.created_at), p.id LIMIT 300`),
    // website cards paid for and not yet published: the customer publishes, so these are a nudge, not staff work
    all(db, `SELECT c.*, u.email, (SELECT MAX(p.paid_at) FROM payments p WHERE p.card_id = c.id AND p.kind = 'card' AND p.status = 'paid') AS paid_at,
        (SELECT MAX(p.test_mode) FROM payments p WHERE p.card_id = c.id AND p.kind = 'card' AND p.status = 'paid') AS test_mode
      FROM cards c JOIN users u ON u.id = c.owner_user_id WHERE c.status = 'paid' AND c.product = 'digital' ORDER BY COALESCE(paid_at, c.updated_at) LIMIT 100`),
    all(db, "SELECT status, COUNT(*) AS n, MIN(created_at) AS oldest FROM custom_requests WHERE status IN ('new', 'talking') GROUP BY status"),
    // a customer tried to pay in the last 7 days and it did not go through, and the same thing has not been paid since
    all(db, `SELECT p.id, p.card_id, p.kind, p.tier, p.size, p.quantity, p.amount_sen, p.status, p.created_at, c.slug, c.draft_json, u.email
      FROM payments p JOIN cards c ON c.id = p.card_id JOIN users u ON u.id = p.user_id
      WHERE p.test_mode = 0 AND p.created_at >= ?1 AND (p.status IN ('failed', 'cancelled') OR (p.status = 'pending' AND p.created_at < ?2))
      AND NOT EXISTS (SELECT 1 FROM payments q WHERE q.card_id = p.card_id AND q.kind = p.kind AND q.status = 'paid' AND q.created_at >= p.created_at)
      AND c.status != 'archived' ORDER BY p.created_at DESC LIMIT 50`, now - 7 * DAY, now - HOUR),
    // the latest build of a card (preview or publish) that failed
    all(db, `SELECT j.id, j.card_id, j.kind, j.error, j.attempts, j.refresh, COALESCE(j.finished_at, j.created_at) AS at, c.slug, c.status AS card_status, c.draft_json, u.email
      FROM card_jobs j JOIN cards c ON c.id = j.card_id JOIN users u ON u.id = c.owner_user_id
      WHERE j.state = 'failed' AND c.status != 'archived'
      AND j.created_at = (SELECT MAX(k.created_at) FROM card_jobs k WHERE k.card_id = j.card_id AND k.kind = j.kind)
      ORDER BY j.created_at DESC LIMIT 30`),
    all<CardRow & { email: string; remove_at: number }>(db, `SELECT * FROM (SELECT cards.*, users.email, ${REMOVE_AT_SQL} AS remove_at FROM cards JOIN users ON users.id = cards.owner_user_id
      WHERE cards.status != 'archived') WHERE remove_at IS NOT NULL AND remove_at <= ?1 ORDER BY remove_at LIMIT 60`, now + 8 * DAY),
    // drafts nobody touched for 90 days are archived by the daily job
    all<CardRow & { email: string }>(db, `SELECT cards.*, users.email FROM cards JOIN users ON users.id = cards.owner_user_id
      WHERE cards.status = 'draft' AND cards.updated_at < ?1 ORDER BY cards.updated_at LIMIT 30`, now - DRAFT_IDLE + 7 * DAY)
  ]);

  const names = (proof: any, draftJson: string) => namesOf(proof?.couple ? proof : parseDraft({ draft_json: draftJson }));
  const queue = orders.map((p) => {
    const proof = json(p.proof_json);
    const delivery = json(p.delivery_json);
    const paidAt = Number(p.paid_at ?? p.created_at);
    const test = !!p.test_mode;
    const hasProof = !!proof;
    return {
      id: p.id, cardId: p.card_id, slug: p.slug, cardStatus: p.card_status, kind: p.kind, names: names(proof, p.draft_json), email: maskEmail(p.email),
      size: p.size, quantity: p.quantity, state: delivery?.state ?? null, whatsapp: last4(proof?.whatsapp ?? delivery?.phone),
      amountSen: p.amount_sen, paidAt, test, proofState: p.proof_state, amendments: p.amendments, hasProof, hasFile: !!p.file_key,
      next: nextAction(p.kind, p.proof_state, hasProof),
      ...dueState(p.kind, paidAt, now, test, Number(p.proof_wait_days ?? 0), p.proof_state === "sent" && p.proof_sent_at ? Number(p.proof_sent_at) : null)
    };
  });
  const sites = websites.map((r) => {
    const paidAt = Number(r.paid_at ?? r.updated_at);
    const draft = parseDraft(r as CardRow);
    return { cardId: r.id, slug: r.slug, names: namesOf(draft), email: maskEmail(r.email), tier: r.tier, paidAt, test: !!r.test_mode,
      age: workingDaysBetween(paidAt, now), days: Math.max(0, Math.floor((now - paidAt) / DAY)), event: typeof draft.date?.start === "string" ? draft.date.start : null };
  });
  if (sites.length) {
    const assets = await assetsByCard(db, sites.map((s) => s.cardId));
    for (const [i, r] of websites.entries()) Object.assign(sites[i], { progress: progressOf(r as CardRow, parseDraft(r as CardRow), assets.get(r.id) ?? []).pct });
  }

  const real = queue.filter((x) => !x.test);
  const count = (f: (x: (typeof queue)[number]) => boolean) => real.filter(f).length;
  const kinds = ["pdf", "video", "print"] as const;
  const counts = {
    total: real.length,
    overdue: count((x) => x.due === "overdue"), soon: count((x) => x.due === "soon"),
    toSend: count((x) => x.proofState === "preparing" && x.next === "send"), withCustomer: count((x) => x.proofState === "sent"),
    toDeliver: count((x) => x.next === "upload" || x.next === "post"),
    byKind: Object.fromEntries(kinds.map((k) => [k, count((x) => x.kind === k)])) as Record<(typeof kinds)[number], number>,
    websites: sites.filter((s) => !s.test).length,
    test: queue.length - real.length
  };

  const removalList = [
    ...removals.map((r) => {
      const at = removesAt(r, parseDraft(r)) ?? r.remove_at;
      return { cardId: r.id, slug: r.slug, names: namesOf(parseDraft(r)), email: maskEmail(r.email), status: r.status, product: r.product, at, reason: "event", noticeSent: !!r.removal_notice_at };
    }),
    ...idle.map((r) => ({ cardId: r.id, slug: r.slug, names: namesOf(parseDraft(r)), email: maskEmail(r.email), status: r.status, product: r.product, at: r.updated_at + DRAFT_IDLE, reason: "idle", noticeSent: false }))
  ].filter((r) => r.at <= now + 7 * DAY).sort((a, b) => a.at - b.at)
    .filter((r, i, list) => list.findIndex((x) => x.cardId === r.cardId) === i);   // a card both idle and past its event: the earlier date

  const req = Object.fromEntries(requests.map((r) => [r.status, Number(r.n)]));
  return {
    now,
    promise: DELIVERY,
    counts,
    queue,
    websites: sites,
    other: {
      requests: { new: req.new ?? 0, talking: req.talking ?? 0, oldest: requests.reduce((m: number | null, r) => (m === null || r.oldest < m ? Number(r.oldest) : m), null) },
      payments: problems.map((p) => ({ id: p.id, cardId: p.card_id, slug: p.slug, names: namesOf(parseDraft(p as CardRow)), email: maskEmail(p.email), kind: p.kind, tier: p.tier,
        size: p.size, quantity: p.quantity, amountSen: p.amount_sen, status: p.status, createdAt: p.created_at })),
      builds: failures.map((j) => ({ id: j.id, cardId: j.card_id, slug: j.slug, names: namesOf(parseDraft(j as CardRow)), email: maskEmail(j.email), kind: j.kind, refresh: !!j.refresh,
        cardStatus: j.card_status, attempts: j.attempts, error: String(j.error ?? "").slice(0, 200), at: j.at })),
      removals: removalList
    }
  };
}

// ---------- Prospek: who is likely to buy

export type LeadFilter = "hot" | "soon" | "all";
export type LeadSort = "score" | "event" | "recent";
const LEAD_POOL = 1000;   // the unpaid cards looked at, most recently touched first

const FROM_PACK = (PRINT_CARDS[0]?.[1] ?? 0) * 100;
/** What the card would be worth: the payment they tried, else the package or product price (printed cards: the smallest pack, estimated). */
function valueOf(row: CardRow, triedSen: number | null): { sen: number | null; estimate: boolean } {
  if (triedSen) return { sen: triedSen, estimate: false };
  if (row.product === "pdf") return { sen: PDF_PRICE_SEN, estimate: false };
  if (row.product === "video") return { sen: VIDEO_PRICE_SEN, estimate: false };
  if (row.product === "print") return { sen: FROM_PACK, estimate: true };
  return row.tier === "custom" ? { sen: null, estimate: false } : { sen: tierPriceSen(row.tier), estimate: !TIERS.some((t) => t.id === row.tier) };
}

/** A start time on the card (date.start, ISO), as ms, or null. */
const eventAt = (draft: Record<string, any>) => { const t = typeof draft.date?.start === "string" ? Date.parse(draft.date.start) : NaN; return Number.isFinite(t) ? t : null; };

export interface LeadCard {
  cardId: string; slug: string; names: string; theme: string | null; product: string; tier: string; lang: string;
  progress: number; complete: boolean; previewed: boolean; previewRecent: boolean; checkoutAt: number | null; failedAt: number | null;
  event: string | null; eventInDays: number | null; updatedAt: number; createdAt: number; valueSen: number | null; estimate: boolean; score: number; hot: boolean; stage: string;
}

export function leadScore(c: Omit<LeadCard, "score" | "hot" | "stage">, now: number) {
  const week = now - 7 * DAY;
  let s = c.progress * 0.5;                                                   // up to 50 for a card filled in
  if (c.checkoutAt) s += c.checkoutAt >= week ? 30 : 15;                      // they opened the payment page
  if (c.failedAt) s += c.failedAt >= week ? 25 : 10;                          // they tried to pay and it failed
  if (c.previewRecent) s += 15; else if (c.previewed) s += 8;
  const idle = now - c.updatedAt;
  s += idle <= 3 * DAY ? 10 : idle <= 7 * DAY ? 6 : idle <= 30 * DAY ? 2 : 0;
  if (c.eventInDays !== null) s += c.eventInDays < 0 ? -40 : c.eventInDays <= 60 ? 10 : c.eventInDays <= 180 ? 4 : 0;
  const hot = !!((c.checkoutAt && c.checkoutAt >= week) || (c.failedAt && c.failedAt >= week) || c.previewRecent);
  const stage = c.failedAt && (!c.checkoutAt || c.failedAt >= c.checkoutAt) ? "failed" : c.checkoutAt ? "checkout" : c.previewed ? "preview" : c.complete ? "complete" : "started";
  return { score: Math.round(s), hot, stage };
}

/** Every unpaid card in the pool, scored, newest activity first. Shared by the list and the CSV. */
async function leadCards(db: D1Database, now: number) {
  const rows = await all<CardRow & { email: string; pending_at: number | null; failed_at: number | null; tried_sen: number | null }>(db,
    `SELECT c.*, u.email,
      (SELECT MAX(p.created_at) FROM payments p WHERE p.card_id = c.id AND p.test_mode = 0 AND p.status = 'pending') AS pending_at,
      (SELECT MAX(p.created_at) FROM payments p WHERE p.card_id = c.id AND p.test_mode = 0 AND p.status IN ('failed', 'cancelled')) AS failed_at,
      (SELECT p.amount_sen FROM payments p WHERE p.card_id = c.id AND p.test_mode = 0 AND p.status != 'paid' ORDER BY p.created_at DESC LIMIT 1) AS tried_sen
    FROM cards c JOIN users u ON u.id = c.owner_user_id
    WHERE c.status = 'draft' AND u.role = 'customer'
    AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.card_id = c.id AND p.status = 'paid' AND p.kind = CASE c.product WHEN 'digital' THEN 'card' ELSE c.product END)
    ORDER BY c.updated_at DESC LIMIT ${LEAD_POOL}`);
  const assets = await assetsByCard(db, rows.map((r) => r.id));
  const today = dayIndex(now);
  return rows.map((r) => {
    const draft = parseDraft(r);
    const { pct, complete } = progressOf(r, draft, assets.get(r.id) ?? []);
    const at = eventAt(draft);
    const value = valueOf(r, r.tried_sen);
    const base = {
      cardId: r.id, slug: r.slug, names: namesOf(draft), theme: typeof draft.theme === "string" ? draft.theme : null, product: r.product ?? "digital", tier: r.tier,
      lang: r.locale || r.lang, progress: pct, complete, previewed: !!r.preview_token, previewRecent: !!(r.preview_expires && r.preview_expires > now),
      checkoutAt: r.pending_at, failedAt: r.failed_at, event: at === null ? null : draft.date.start, eventInDays: at === null ? null : dayIndex(at) - today,
      updatedAt: r.updated_at, createdAt: r.created_at, valueSen: value.sen, estimate: value.estimate
    };
    return { owner: r.owner_user_id, email: r.email, card: { ...base, ...leadScore(base, now) } as LeadCard };
  });
}

const matches = (c: LeadCard, filter: LeadFilter) => filter === "all" ? true : filter === "hot" ? c.hot : c.eventInDays !== null && c.eventInDays >= 0 && c.eventInDays <= 60;

export async function adminLeads(db: D1Database, now: number, { filter = "hot", sort = "score", offset = 0, limit = 25 }: { filter?: LeadFilter; sort?: LeadSort; offset?: number; limit?: number } = {}) {
  const cards = await leadCards(db, now);
  const accounts = new Map<string, { userId: string; email: string; cards: LeadCard[] }>();
  for (const { owner, email, card } of cards) {
    const a = accounts.get(owner) ?? { userId: owner, email: maskEmail(email), cards: [] };
    a.cards.push(card);
    accounts.set(owner, a);
  }
  const all = [...accounts.values()].map((a) => {
    a.cards.sort((x, y) => y.score - x.score);
    const upcoming = a.cards.map((c) => c.eventInDays).filter((d): d is number => d !== null && d >= 0);
    return { ...a, score: a.cards[0].score, hot: a.cards.some((c) => c.hot), lastActive: Math.max(...a.cards.map((c) => c.updatedAt)),
      soonest: upcoming.length ? Math.min(...upcoming) : null, valueSen: a.cards.reduce((s, c) => s + (c.valueSen ?? 0), 0) };
  });
  const counts = { hot: all.filter((a) => a.cards.some((c) => matches(c, "hot"))).length, soon: all.filter((a) => a.cards.some((c) => matches(c, "soon"))).length, all: all.length };
  const picked = all.filter((a) => a.cards.some((c) => matches(c, filter)));
  picked.sort(sort === "event" ? (a, b) => (a.soonest ?? 1e9) - (b.soonest ?? 1e9) || b.score - a.score
    : sort === "recent" ? (a, b) => b.lastActive - a.lastActive
    : (a, b) => b.score - a.score || b.lastActive - a.lastActive);
  return { counts, total: picked.length, offset, limit, pool: LEAD_POOL, truncated: cards.length >= LEAD_POOL, leads: picked.slice(offset, offset + limit) };
}

/** The leads as CSV rows (one per card), with the full email: only for the recently re-authenticated export. */
export async function leadRows(db: D1Database, now: number, filter: LeadFilter) {
  const cards = await leadCards(db, now);
  return cards.filter(({ card }) => matches(card, filter)).sort((a, b) => b.card.score - a.card.score);
}

export async function leadEmail(db: D1Database, userId: string) {
  return (await db.prepare("SELECT u.email FROM users u WHERE u.id = ? AND u.role = 'customer'").bind(userId).first<{ email: string }>())?.email ?? null;
}
