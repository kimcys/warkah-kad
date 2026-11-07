import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { harness } from "./helpers";
import { build, finishJob, readyCard, type H } from "./build-helpers";

const claim = async (h: H) => (await h.json(await build(h, "POST", "/claim"))).job;
const clearQueue = () => env.DB.prepare("UPDATE card_jobs SET state = 'ready' WHERE state IN ('queued', 'building')").run();

/** A live card with two gifts in its list: g1 (RM100, single) and g2 (RM900, shared). */
async function liveCard(h: H) {
  await clearQueue();
  const card = await readyCard(h);
  await env.DB.prepare("UPDATE cards SET status = 'paid' WHERE id = ?").bind(card.id).run();
  await h.call("POST", `/api/cards/${card.id}/preview`, {}, card.cookie);
  await finishJob(h, (await claim(h)).id);
  await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie);
  await finishJob(h, (await claim(h)).id);
  const row = (await env.DB.prepare("SELECT slug, draft_json FROM cards WHERE id = ?").bind(card.id).first<{ slug: string; draft_json: string }>())!;
  const draft = JSON.parse(row.draft_json);
  draft.gifts = { items: [{ id: "g1", name: "Set pinggan", price: "100.00", url: "https://shopee.com.my/a", note: "" }, { id: "g2", name: "Peti sejuk", price: "900.00", url: "https://shopee.com.my/b", note: "" }] };
  await env.DB.prepare("UPDATE cards SET draft_json = ? WHERE id = ?").bind(JSON.stringify(draft), card.id).run();
  return { ...card, slug: row.slug };
}
const guest = (h: H, slug: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  h.app.request(`https://kad.test/api/g/${slug}${path}`, { method, headers: { "Content-Type": "application/json", "cf-connecting-ip": h.ip, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }, env);
const admin = async (h: H) => { const email = `admin-${Math.random().toString(36).slice(2)}@example.com`; const cookie = await h.signIn(email); await env.DB.prepare("UPDATE users SET role = 'admin' WHERE email = ?").bind(email).run(); return cookie; };

describe("guests of a published card", () => {
  it("send an RSVP and a wish, and the card reads the counts and the wishes back", async () => {
    const h = harness();
    const card = await liveCard(h);
    expect((await guest(h, card.slug, "POST", "/rsvps", { name: "Aisyah", attendance: "Hadir", guests: 2 })).status).toBe(201);
    expect((await guest(h, card.slug, "POST", "/rsvps", { name: "Hafiz", attendance: "Tidak Hadir", guests: 5 })).status).toBe(201);
    expect(await h.json(await guest(h, card.slug, "GET", "/rsvp-stats"))).toEqual({ guests: 2, attending: 1, notAttending: 1 });

    await guest(h, card.slug, "POST", "/wishes", { name: "Siti", message: "Semoga bahagia" });
    await guest(h, card.slug, "POST", "/wishes", { name: "Ali", message: "Tahniah" });
    const page = await h.json(await guest(h, card.slug, "GET", "/wishes?page=1&size=1"));
    expect(page).toMatchObject({ page: 1, totalPages: 2, hasMore: true });
    expect(page.wishes).toHaveLength(1);
    expect(page.wishes[0]).toMatchObject({ name: "Ali", message: "Tahniah" });         // newest first
    expect(typeof page.wishes[0].createdAt).toBe("string");
    const last = await h.json(await guest(h, card.slug, "GET", "/wishes?page=9&size=1"));   // a page past the end is the last page
    expect(last).toMatchObject({ page: 2, hasMore: false });
    expect(last.wishes[0].name).toBe("Siti");
  });

  it("are held to what the card allows: not coming means 0 guests, and one RSVP is capped by the card's own limit", async () => {
    const h = harness();
    const card = await liveCard(h);
    await guest(h, card.slug, "POST", "/rsvps", { name: "Ramai", attendance: "Hadir", guests: 9 });
    await guest(h, card.slug, "POST", "/rsvps", { name: "Tiada", attendance: "Tidak Hadir", guests: 3 });
    const rows = (await env.DB.prepare("SELECT name, guests FROM rsvps WHERE card_id = ? ORDER BY name").bind(card.id).all<{ name: string; guests: number }>()).results;
    expect(rows).toEqual([{ name: "Ramai", guests: 2 }, { name: "Tiada", guests: 0 }]);
    for (const bad of [{ name: "", attendance: "Hadir", guests: 1 }, { name: "A", attendance: "Mungkin", guests: 1 }, { name: "A", attendance: "Hadir", guests: "2" }, { name: "A", attendance: "Hadir", guests: 1, extra: 1 }, { name: "x".repeat(81), attendance: "Hadir", guests: 1 }]) {
      expect((await guest(h, card.slug, "POST", "/rsvps", bad)).status).toBe(400);
    }
    expect((await guest(h, card.slug, "POST", "/wishes", { name: "A", message: "x".repeat(181) })).status).toBe(400);
  });

  it("claim gifts: a single gift once (even for two guests at the same moment), a shared one by several", async () => {
    const h = harness();
    const card = await liveCard(h);
    expect((await guest(h, card.slug, "POST", "/gifts", { giftId: "g1", name: "Aisyah" })).status).toBe(201);
    const again = await guest(h, card.slug, "POST", "/gifts", { giftId: "g1", name: "Siti" });
    expect(again.status).toBe(409);
    expect((await h.json(again)).error).toBe("taken");
    const [x, y] = await Promise.all([guest(h, card.slug, "POST", "/gifts", { giftId: "g2", name: "Ali" }), guest(h, card.slug, "POST", "/gifts", { giftId: "g2", name: "Abu" })]);
    expect([x.status, y.status]).toEqual([201, 201]);                                // RM900 is above the limit: shared
    expect((await guest(h, card.slug, "POST", "/gifts", { giftId: "g9", name: "Ali" })).status).toBe(404);       // not in the list
    expect((await guest(h, card.slug, "POST", "/gifts", { giftId: "../x", name: "Ali" })).status).toBe(400);
    const claims = (await h.json(await guest(h, card.slug, "GET", "/gifts"))).claims;
    expect(claims.g1.map((k: { name: string }) => k.name)).toEqual(["Aisyah"]);
    expect(claims.g2.map((k: { name: string }) => k.name).sort()).toEqual(["Abu", "Ali"]);
  });

  it("find nothing at an address with no live card", async () => {
    const h = harness();
    const card = await liveCard(h);
    expect((await guest(h, "tiada-kad-ini", "POST", "/wishes", { name: "A", message: "x" })).status).toBe(404);
    expect((await guest(h, "tiada-kad-ini", "GET", "/rsvp-stats")).status).toBe(404);
    await h.call("POST", `/api/cards/${card.id}/unpublish`, {}, card.cookie);          // taken down: nothing more is collected
    expect((await guest(h, card.slug, "POST", "/rsvps", { name: "A", attendance: "Hadir", guests: 1 })).status).toBe(404);
  });

  it("are rate limited, one visitor at a time", async () => {
    const h = harness();
    const card = await liveCard(h);
    let last = 0;
    for (let i = 0; i < 11; i++) last = (await guest(h, card.slug, "POST", "/wishes", { name: "A", message: `ucapan ${i}` })).status;
    expect(last).toBe(429);
    const other = await h.app.request(`https://kad.test/api/g/${card.slug}/wishes`, { method: "POST", headers: { "Content-Type": "application/json", "cf-connecting-ip": "203.0.113.77" }, body: JSON.stringify({ name: "B", message: "dari telefon lain" }) }, env);
    expect(other.status).toBe(201);
  });

  it("can be called from the card's own host (CORS), and from nowhere else", async () => {
    const h = harness();
    const card = await liveCard(h);
    const from = (origin: string) => guest(h, card.slug, "OPTIONS", "/rsvps", undefined, { Origin: origin });
    const ok = await h.app.request(`https://kad.test/api/g/${card.slug}/rsvps`, { method: "OPTIONS", headers: { Origin: "https://cards.test", "cf-connecting-ip": h.ip } }, { ...env, CARD_HOST: "cards.test" });
    expect(ok.status).toBe(204);
    expect(ok.headers.get("access-control-allow-origin")).toBe("https://cards.test");
    const stranger = await from("https://evil.example");
    expect(stranger.headers.get("access-control-allow-origin")).toBeNull();
    // a cross-origin POST from the card's host is not stopped by the same-origin rule used for the account's own API
    const post = await h.app.request(`https://kad.test/api/g/${card.slug}/wishes`, { method: "POST", headers: { Origin: "https://cards.test", "Content-Type": "application/json", "cf-connecting-ip": h.ip }, body: JSON.stringify({ name: "A", message: "dari kad" }) }, { ...env, CARD_HOST: "cards.test" });
    expect(post.status).toBe(201);
  });
});

describe("the customer's view of their guests", () => {
  it("lists RSVPs, wishes and gift claims with names, only for the owner (and staff)", async () => {
    const h = harness();
    const card = await liveCard(h);
    await guest(h, card.slug, "POST", "/rsvps", { name: "Aisyah", attendance: "Hadir", guests: 2 });
    await guest(h, card.slug, "POST", "/wishes", { name: "Siti", message: "Semoga bahagia" });
    await guest(h, card.slug, "POST", "/gifts", { giftId: "g1", name: "Ali" });
    const mine = await h.json(await h.call("GET", `/api/cards/${card.id}/guests`, undefined, card.cookie));
    expect(mine.rsvps).toMatchObject([{ name: "Aisyah", attendance: "Hadir", guests: 2 }]);
    expect(mine.wishes).toMatchObject([{ name: "Siti", message: "Semoga bahagia" }]);
    expect(mine.gifts[0]).toMatchObject({ giftId: "g1", title: "Set pinggan", claims: [{ name: "Ali" }] });
    expect(mine.gifts[1]).toMatchObject({ giftId: "g2", claims: [] });
    expect(mine.stats).toEqual({ guests: 2, attending: 1, notAttending: 0 });

    expect((await h.call("GET", `/api/cards/${card.id}/guests`)).status).toBe(401);
    const other = await h.signIn(`o-${Math.random().toString(36).slice(2)}@example.com`);
    expect((await h.call("GET", `/api/cards/${card.id}/guests`, undefined, other)).status).toBe(404);
    expect((await h.call("GET", `/api/cards/${card.id}/guests`, undefined, await admin(h))).status).toBe(200);
    await h.call("POST", `/api/cards/${card.id}/unpublish`, {}, card.cookie);
    expect((await h.json(await h.call("GET", `/api/cards/${card.id}/guests`, undefined, card.cookie))).rsvps).toHaveLength(1);   // taken down, but their answers stay theirs
  });

  it("exports each list as a spreadsheet file that cannot run a guest's text as a formula", async () => {
    const h = harness();
    const card = await liveCard(h);
    await guest(h, card.slug, "POST", "/rsvps", { name: "=HYPERLINK(\"http://x\")", attendance: "Hadir", guests: 1 });
    await guest(h, card.slug, "POST", "/wishes", { name: "Siti", message: "Ucapan, dengan \"petikan\"" });
    const res = await h.call("GET", `/api/cards/${card.id}/guests.csv?kind=rsvps`, undefined, card.cookie);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toContain(`${card.slug}-rsvps.csv`);
    const text = await res.text();
    expect(text.startsWith("﻿\"Nama\",\"Kehadiran\"")).toBe(true);
    expect(text).toContain("\"'=HYPERLINK(\"\"http://x\"\")\"");
    const wishes = await (await h.call("GET", `/api/cards/${card.id}/guests.csv?kind=wishes`, undefined, card.cookie)).text();
    expect(wishes).toContain("\"Ucapan, dengan \"\"petikan\"\"\"");
    expect((await h.call("GET", `/api/cards/${card.id}/guests.csv?kind=gifts`, undefined, card.cookie)).status).toBe(200);
    expect((await h.call("GET", `/api/cards/${card.id}/guests.csv?kind=nope`, undefined, card.cookie)).status).toBe(400);
  });

  it("lets the customer remove a wish from their card", async () => {
    const h = harness();
    const card = await liveCard(h);
    await guest(h, card.slug, "POST", "/wishes", { name: "Siti", message: "Tidak sesuai" });
    const wish = (await h.json(await h.call("GET", `/api/cards/${card.id}/guests`, undefined, card.cookie))).wishes[0];
    const other = await h.signIn(`o-${Math.random().toString(36).slice(2)}@example.com`);
    expect((await h.call("DELETE", `/api/cards/${card.id}/wishes/${wish.id}`, undefined, other)).status).toBe(404);
    expect((await h.call("DELETE", `/api/cards/${card.id}/wishes/${wish.id}`, undefined, card.cookie)).status).toBe(200);
    expect((await h.call("DELETE", `/api/cards/${card.id}/wishes/${wish.id}`, undefined, card.cookie)).status).toBe(404);
    expect((await h.json(await guest(h, card.slug, "GET", "/wishes"))).wishes).toEqual([]);
  });
});
