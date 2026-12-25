import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { cleanup } from "../src/lib/cleanup";
import type { EmailMessage, EmailSender } from "../src/lib/email";
import { removalAt } from "../src/lib/cards";
import { harness } from "./helpers";
import { build, buildEnv, finishJob, readyCard, type H } from "./build-helpers";

// Every card is removed 60 days after its event (lib/cleanup.ts), with a reminder to its owner about a week before.
const DAY = 86_400_000;
const CARD_HOST = "cards.test";
// readyCard's event: 15 May 2027, 11:00 to 16:00 Malaysian time. Removed at the end of 14 July (day 60), so at 00:00 on 15 July (16:00 UTC on the 14th).
const REMOVE_AT = Date.UTC(2027, 6, 14, 16);
const RUN = 4 * 3_600_000;   // the daily cleanup runs at 04:00 Malaysian time

const asHost = (h: H, path: string) => h.app.request(`https://${CARD_HOST}${path}`, { headers: { "cf-connecting-ip": h.ip } }, { ...buildEnv, CARD_HOST });
const claim = async (h: H) => (await h.json(await build(h, "POST", "/claim"))).job;
const count = async (table: string, id: string) => (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE card_id = ?`).bind(id).first<{ n: number }>())!.n;
const files = async (prefix: string) => (await env.MEDIA.list({ prefix })).objects.length;
const inbox = () => {
  const sent: EmailMessage[] = [];
  const sender: EmailSender = { send: async (m) => (sent.push(m), { id: `t-${sent.length}` }) };
  return { sent, sender };
};

/** A published card with guests' replies, an uploaded file, a preview, a live build and a delivered PDF. */
async function liveCard(h: H) {
  await env.DB.prepare("UPDATE card_jobs SET state = 'ready' WHERE state IN ('queued', 'building')").run();
  const card = await readyCard(h);
  await env.DB.prepare("UPDATE cards SET status = 'paid' WHERE id = ?").bind(card.id).run();
  await h.call("POST", `/api/cards/${card.id}/preview`, {}, card.cookie);
  await finishJob(h, (await claim(h)).id);
  await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie);
  await finishJob(h, (await claim(h)).id);
  const row = (await env.DB.prepare("SELECT slug, preview_token, owner_user_id FROM cards WHERE id = ?").bind(card.id).first<{ slug: string; preview_token: string; owner_user_id: string }>())!;
  const now = h.clock.now;
  await env.DB.batch([
    env.DB.prepare("INSERT INTO rsvps (id, card_id, name, attendance, guests, created_at) VALUES (?, ?, 'Ali', 'Hadir', 2, ?)").bind(crypto.randomUUID(), card.id, now),
    env.DB.prepare("INSERT INTO wishes (id, card_id, name, message, created_at) VALUES (?, ?, 'Siti', 'Tahniah', ?)").bind(crypto.randomUUID(), card.id, now),
    env.DB.prepare("INSERT INTO gift_claims (id, card_id, gift_id, name, created_at) VALUES (?, ?, 'g1', 'Abu', ?)").bind(crypto.randomUUID(), card.id, now),
    env.DB.prepare("INSERT INTO payments (id, card_id, user_id, kind, amount_sen, status, provider, created_at, paid_at, file_key, delivered_at) VALUES (?, ?, ?, 'pdf', 2900, 'paid', 'fake', ?, ?, ?, ?)")
      .bind(`pay-${card.id}`, card.id, row.owner_user_id, now, now, `pdf/${card.id}/pay-${card.id}.pdf`, now)
  ]);
  await env.MEDIA.put(`pdf/${card.id}/pay-${card.id}.pdf`, "%PDF-1.4");
  return { ...card, ...row };
}
const cardRow = (id: string) => env.DB.prepare("SELECT status, draft_json, live_job, removal_notice_at FROM cards WHERE id = ?").bind(id).first<{ status: string; draft_json: string; live_job: string | null; removal_notice_at: number | null }>();

describe("removal 60 days after the event", () => {
  it("computes the end of the 60th day in Malaysian time, from the later of start and end", () => {
    expect(removalAt({ date: { start: "2027-05-15T11:00:00+08:00", end: "2027-05-15T16:00:00+08:00" } })).toBe(REMOVE_AT);
    expect(removalAt({ date: { start: "2027-05-15T23:30:00+08:00" } })).toBe(REMOVE_AT);          // 15:30 UTC: still 15 May in Malaysia
    expect(removalAt({ date: { start: "2027-05-14T10:00:00+08:00", end: "2027-05-15T01:00:00+08:00" } })).toBe(REMOVE_AT);
    expect(removalAt({})).toBeNull();
    expect(removalAt({ date: { start: "" } })).toBeNull();
  });

  it("warns the owner once a week before, keeps the card at 59 days and removes it with its files and guests at 60, keeping payments", async () => {
    const h = harness();
    const card = await liveCard(h);
    const { sent, sender } = inbox();
    const mine = () => sent.filter((m) => m.to === card.email);
    const shown = async () => (await h.json(await h.call("GET", `/api/cards/${card.id}`, undefined, card.cookie))).card.removesAt;
    expect(await shown()).toBe(REMOVE_AT);

    // eight days before: nothing yet
    await cleanup(env, REMOVE_AT - 8 * DAY + RUN, sender);
    expect(mine()).toHaveLength(0);
    // seven days before: one reminder, and only one however often the job runs
    await cleanup(env, REMOVE_AT - 7 * DAY + RUN, sender);
    await cleanup(env, REMOVE_AT - 7 * DAY + RUN, sender);
    await cleanup(env, REMOVE_AT - 6 * DAY + RUN, sender);
    expect(mine()).toHaveLength(1);
    expect(mine()[0].subject).toContain("Dina & Farid");
    expect(mine()[0].text).toContain("15 Julai 2027");
    expect(mine()[0].text).toContain(`/app/cards/${card.id}/guests`);
    expect((await cardRow(card.id))!.removal_notice_at).toBe(REMOVE_AT - 7 * DAY + RUN);
    h.clock.now = REMOVE_AT - 7 * DAY + RUN;     // the clock jumped: the old session is gone, sign in again
    card.cookie = await h.signIn(card.email);
    expect(await shown()).toBe(REMOVE_AT);

    // day 60 (59 days after the event's day ended): still there
    await cleanup(env, REMOVE_AT - DAY + RUN, sender);
    expect((await cardRow(card.id))!.status).toBe("live");
    expect((await asHost(h, `/${card.slug}/`)).status).toBe(200);
    expect(await count("rsvps", card.id)).toBe(1);

    // the night after day 60: gone
    await cleanup(env, REMOVE_AT + RUN, sender);
    expect(await cardRow(card.id)).toMatchObject({ status: "archived", draft_json: "{}", live_job: null });
    const page = await asHost(h, `/${card.slug}/`);
    expect(page.status).toBe(404);
    for (const table of ["rsvps", "wishes", "gift_claims", "card_assets", "card_jobs"]) expect(await count(table, card.id)).toBe(0);
    for (const prefix of [`cards/${card.id}/`, `live/${card.slug}/`, `previews/${card.preview_token}/`, `pdf/${card.id}/`]) expect(await files(prefix)).toBe(0);
    const payment = await env.DB.prepare("SELECT status, amount_sen, file_key, delivered_at FROM payments WHERE card_id = ?").bind(card.id).first();
    expect(payment).toMatchObject({ status: "paid", amount_sen: 2900, file_key: null });
    expect((payment as { delivered_at: number }).delivered_at).toBeTruthy();
    // the address stays reserved
    expect(await env.DB.prepare("SELECT slug FROM cards WHERE id = ?").bind(card.id).first("slug")).toBe(card.slug);

    // running again changes nothing and sends nothing
    const again = await cleanup(env, REMOVE_AT + RUN + DAY, sender);
    expect(again.removed).toBe(0);
    expect(mine()).toHaveLength(1);
    expect(await cardRow(card.id)).toMatchObject({ status: "archived", draft_json: "{}" });
  });

  it("never removes a card sooner than six days after its reminder, and not without one (until a month late)", async () => {
    const h = harness();
    const card = await liveCard(h);
    const { sent, sender } = inbox();
    // already past its date when the rule arrives, and no email sender: it waits
    await cleanup(env, REMOVE_AT + 10 * DAY + RUN, null);
    expect((await cardRow(card.id))!.status).toBe("live");
    // the reminder goes now; the removal follows six days later
    await cleanup(env, REMOVE_AT + 11 * DAY + RUN, sender);
    expect(sent.filter((m) => m.to === card.email)).toHaveLength(1);
    expect(sent.find((m) => m.to === card.email)!.text).toContain("1 Ogos 2027");   // 26 July 04:00 + 6 days, shown as its day
    expect((await cardRow(card.id))!.status).toBe("live");
    await cleanup(env, REMOVE_AT + 16 * DAY + RUN, sender);
    expect((await cardRow(card.id))!.status).toBe("live");
    await cleanup(env, REMOVE_AT + 17 * DAY + RUN, sender);
    expect((await cardRow(card.id))!.status).toBe("archived");

    // a card whose reminder can never be sent goes a month after its date
    const other = await liveCard(harness());
    await cleanup(env, REMOVE_AT + 29 * DAY + RUN, null);
    expect((await cardRow(other.id))!.status).toBe("live");
    await cleanup(env, REMOVE_AT + 30 * DAY + RUN, null);
    expect((await cardRow(other.id))!.status).toBe("archived");
  });

  it("sends a new reminder when the date moves later, and leaves cards without a date to the draft rule", async () => {
    const h = harness();
    const card = await liveCard(h);
    const { sent, sender } = inbox();
    await cleanup(env, REMOVE_AT - 7 * DAY + RUN, sender);
    expect(sent.filter((m) => m.to === card.email)).toHaveLength(1);
    // the couple corrects the date: a month later
    await env.DB.prepare("UPDATE cards SET draft_json = json_set(draft_json, '$.date.start', '2027-06-15T11:00:00+08:00', '$.date.end', '2027-06-15T16:00:00+08:00') WHERE id = ?").bind(card.id).run();
    await cleanup(env, REMOVE_AT + RUN, sender);
    expect((await cardRow(card.id))).toMatchObject({ status: "live", removal_notice_at: null });
    const later = Date.UTC(2027, 7, 14, 16);
    await cleanup(env, later - 7 * DAY + RUN, sender);
    expect(sent.filter((m) => m.to === card.email)).toHaveLength(2);
    await cleanup(env, later + RUN, sender);
    expect((await cardRow(card.id))!.status).toBe("archived");

    // no date: never removed by this rule (a paid card, so the 90-day draft rule does not take it either)
    const undated = await readyCard(harness());
    await env.DB.prepare("UPDATE cards SET status = 'paid', draft_json = json_remove(draft_json, '$.date') WHERE id = ?").bind(undated.id).run();
    await cleanup(env, REMOVE_AT + 400 * DAY, sender);
    expect((await cardRow(undated.id))!.status).toBe("paid");
    expect(sent.filter((m) => m.to === undated.email)).toHaveLength(0);
  });
});
