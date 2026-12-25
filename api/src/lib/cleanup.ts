import { MIN_NOTICE_DAYS, NOTICE_DAYS, REMOVE_AFTER_DAYS, namesOf, parseDraft, removalAt, type CardRow } from "./cards";
import type { EmailSender } from "./email";
import { removalNotice } from "./emails";
import { deletePrefix, previewPrefix } from "./previews";

const DAY = 86_400_000;
export const DRAFT_IDLE = 90 * DAY;   // a card draft nobody touched for this long is archived and its files deleted
const REMOVE_BATCH = 50;       // cards removed per run (each lists and deletes its files); the rest follow the next night
const NOTICE_BATCH = 100;      // reminder emails per run
const NOTICE_LATE = 30 * DAY;  // a card whose reminder could not be sent is removed anyway this long after its date

/**
 * The card's removal time in SQL, in milliseconds (or NULL without a date): the same as removalAt in lib/cards.ts. The later of date.start
 * and date.end, as its Malaysian calendar day, plus 61 days, at 00:00 Malaysian time. julianday reads the ISO offset the draft stores.
 */
const EVENT_JD = "(CASE WHEN json_valid(draft_json) THEN max(coalesce(julianday(json_extract(draft_json, '$.date.start')), 0), coalesce(julianday(json_extract(draft_json, '$.date.end')), 0)) ELSE 0 END)";   // a row that is not JSON must not stop the job
export const REMOVE_AT_SQL = `(CASE WHEN ${EVENT_JD} > 0 THEN CAST(round((julianday(date(${EVENT_JD}, '+8 hours'), '+${REMOVE_AFTER_DAYS + 1} days') - 2440587.5) * 86400000) AS INTEGER) - 28800000 END)`;

/**
 * Takes a card away and keeps its row (the address stays reserved, payments keep pointing at it): the card goes offline at once, its draft,
 * guests' replies, uploads, previews and live files go. Shared by the owner's delete (routes/cards.ts) and the removal after the event.
 * Only the version read is changed: false if the card changed meanwhile (nothing was done; the caller may try again).
 */
export async function removeCard(env: Cloudflare.Env, row: CardRow, now: number): Promise<boolean> {
  const db = env.DB;
  const [result] = await db.batch([
    db.prepare(`UPDATE cards SET status='archived', draft_json='{}', draft_version=draft_version+1,
      live_job=NULL, live_json=NULL, live_version=NULL, published_at=NULL,
      preview_token=NULL, preview_job=NULL, preview_expires=NULL, preview_version=NULL, updated_at=?1
      WHERE id=?2 AND owner_user_id=?3 AND draft_version=?4 AND status=?5`)
      .bind(now, row.id, row.owner_user_id, row.draft_version, row.status),
    ...["card_assets", "card_jobs", "rsvps", "wishes", "gift_claims"].map(table =>
      db.prepare(`DELETE FROM ${table} WHERE card_id=?1 AND EXISTS (SELECT 1 FROM cards WHERE id=?1 AND status='archived')`).bind(row.id))
  ]);
  if (!result.meta.changes) return false;
  const prefixes = [`cards/${row.id}/`, `live/${row.slug}/`];   // the address belongs to this card only (it stays reserved), so every build under it goes
  if (row.preview_token) prefixes.push(`previews/${row.preview_token}/`);
  await Promise.all(prefixes.map(prefix => deletePrefix(env.MEDIA, prefix).catch(e => console.error("Card media cleanup failed", e))));
  return true;
}

/**
 * Every card, published or not, paid or not, is removed 60 days after its event (Malaysian time, end of the day): as the owner's delete,
 * and the PDF or video delivered for it goes too (the payment rows stay, for the accounts, without the file). Never sooner than
 * MIN_NOTICE_DAYS after the reminder (so a card whose date was set late, or that existed before this rule, still gets its warning),
 * unless the reminder could not be sent for a month. Cards without a date are left to the 90-day draft rule. Safe to run again.
 */
async function removeEndedCards(env: Cloudflare.Env, now: number): Promise<number> {
  let removed = 0;
  const rows = await env.DB.prepare(
    `SELECT * FROM (SELECT cards.*, ${REMOVE_AT_SQL} AS remove_at FROM cards WHERE status != 'archived') ` +
    "WHERE remove_at <= ?1 AND (removal_notice_at <= ?2 OR remove_at <= ?3) ORDER BY remove_at LIMIT ?4"
  ).bind(now, now - MIN_NOTICE_DAYS * DAY + 3_600_000, now - NOTICE_LATE, REMOVE_BATCH).all<CardRow>();
  for (const row of rows.results) {
    if (!(await removeCard(env, row, now))) continue;
    for (const kind of ["pdf", "video"]) await deletePrefix(env.MEDIA, `${kind}/${row.id}/`).catch(e => console.error("delivered file delete failed", e));
    await env.DB.prepare("UPDATE payments SET file_key = NULL WHERE card_id = ? AND file_key IS NOT NULL").bind(row.id).run();
    removed++;
  }
  return removed;
}

/**
 * The reminder, NOTICE_DAYS before removal: one email per card (removal_notice_at records it). If the couple then moves the date later,
 * the record is cleared, so the new date gets its own reminder. Without an email sender (tests, a misconfigured Worker) nothing is sent.
 */
async function sendRemovalNotices(env: Cloudflare.Env, now: number, email: EmailSender | null): Promise<number> {
  await env.DB.prepare(`UPDATE cards SET removal_notice_at = NULL WHERE removal_notice_at IS NOT NULL AND status != 'archived' AND ${REMOVE_AT_SQL} - ?1 > removal_notice_at`)
    .bind((NOTICE_DAYS + 1) * DAY).run();
  if (!email) return 0;
  let sent = 0;
  const rows = await env.DB.prepare(
    `SELECT * FROM (SELECT cards.*, users.email AS owner_email, ${REMOVE_AT_SQL} AS remove_at FROM cards JOIN users ON users.id = cards.owner_user_id ` +
    "WHERE cards.status != 'archived' AND cards.removal_notice_at IS NULL) WHERE remove_at - ?1 <= ?2 LIMIT ?3"
  ).bind(NOTICE_DAYS * DAY, now, NOTICE_BATCH).all<CardRow & { owner_email: string; remove_at: number }>();
  const origin = env.PUBLIC_ORIGIN.replace(/\/$/, "");
  for (const row of rows.results) {
    const draft = parseDraft(row);
    const website = (row.product ?? "digital") === "digital";
    const removeAt = Math.max(removalAt(draft) ?? row.remove_at, now + MIN_NOTICE_DAYS * DAY);   // what removesAt will show once this is recorded
    try {
      await email.send({ to: row.owner_email, ...removalNotice({ names: namesOf(draft), removeAt, website, link: `${origin}/app/cards/${row.id}${website ? "/guests" : ""}` }) },
        { idempotencyKey: `card-removal-${row.id}-${row.remove_at}` });
    } catch (e) { console.error("removal notice failed", e); continue; }
    await env.DB.prepare("UPDATE cards SET removal_notice_at = ? WHERE id = ? AND removal_notice_at IS NULL").bind(now, row.id).run();
    sent++;
  }
  return sent;
}

/**
 * Card drafts nobody has touched for 90 days: their files go, their text is cleared and they are archived (the row stays, so the address is not reused by accident).
 * Published cards (live) and paid ones are never touched here.
 */
async function purgeIdleCards(env: Cloudflare.Env, now: number): Promise<number> {
  let files = 0;
  const cards = await env.DB.prepare("SELECT id FROM cards WHERE status = 'draft' AND updated_at < ? LIMIT 100").bind(now - DRAFT_IDLE).all<{ id: string }>();
  for (const card of cards.results) {
    const assets = await env.DB.prepare("SELECT r2_key FROM card_assets WHERE card_id = ?").bind(card.id).all<{ r2_key: string }>();
    const keys = assets.results.map((a) => a.r2_key);
    for (let i = 0; i < keys.length; i += 1000) await env.MEDIA.delete(keys.slice(i, i + 1000)).catch((e) => console.error("card file delete failed", e));
    files += keys.length;
    await env.DB.batch([
      env.DB.prepare("DELETE FROM card_assets WHERE card_id = ?").bind(card.id),
      env.DB.prepare("UPDATE cards SET status = 'archived', draft_json = '{}', updated_at = ? WHERE id = ?").bind(now, card.id)
    ]);
  }
  return files;
}

/** Previews are kept 7 days after the last build; then their files go (the card keeps its link, so the next preview has the same address). */
async function purgeExpiredPreviews(env: Cloudflare.Env, now: number): Promise<number> {
  let files = 0;
  const cards = await env.DB.prepare("SELECT id, preview_token, preview_job FROM cards WHERE preview_job IS NOT NULL AND preview_expires < ? LIMIT 100").bind(now).all<{ id: string; preview_token: string; preview_job: string }>();
  for (const card of cards.results) {
    files += await deletePrefix(env.MEDIA, previewPrefix(card.preview_token, card.preview_job)).catch((e) => { console.error("preview delete failed", e); return 0; });
    await env.DB.prepare("UPDATE cards SET preview_job = NULL, preview_version = NULL, preview_expires = NULL WHERE id = ?").bind(card.id).run();
  }
  await env.DB.prepare("DELETE FROM card_jobs WHERE state IN ('ready', 'failed') AND finished_at < ?").bind(now - 30 * DAY).run();
  return files;
}

/**
 * Daily job: prunes counters, one-time codes and sessions that can no longer matter, warns owners and removes cards 60 days after their event,
 * archives idle drafts and removes expired previews.
 */
export async function cleanup(env: Cloudflare.Env, now: number, email: EmailSender | null = null): Promise<{ files: number; notices: number; removed: number }> {
  await env.DB.batch([
    env.DB.prepare("DELETE FROM security_events WHERE occurred_at < ?").bind(now - 365 * DAY),
    env.DB.prepare("DELETE FROM rate_limits WHERE window_start < ?").bind(now - 2 * DAY),
    env.DB.prepare("DELETE FROM otp_codes WHERE expires_at < ?").bind(now - DAY),
    env.DB.prepare("DELETE FROM sessions WHERE expires_at < ? OR (mfa_at IS NOT NULL AND last_seen <= ?)").bind(now, now - 900000),
    env.DB.prepare("DELETE FROM email_log WHERE kind = 'otp' AND sent_at < ?").bind(now - 30 * DAY)
  ]);
  const notices = await sendRemovalNotices(env, now, email);
  const removed = await removeEndedCards(env, now);
  const files = (await purgeIdleCards(env, now)) + (await purgeExpiredPreviews(env, now));
  console.log("cleanup", JSON.stringify({ files, notices, removed }));
  return { files, notices, removed };
}
