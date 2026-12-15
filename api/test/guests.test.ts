import { grantTestAdmin } from "./helpers";
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { harness } from "./helpers";
import { build, finishJob, readyCard, webp, type H } from "./build-helpers";

const claim = async (h: H) => (await h.json(await build(h, "POST", "/claim"))).job;
const clearQueue = () => env.DB.prepare("UPDATE card_jobs SET state = 'ready' WHERE state IN ('queued', 'building')").run();

/** A live card with two gifts in its list: g1 (RM100, single) and g2 (RM900, shared). */
async function liveCard(h: H) {
  await clearQueue();
  const card = await readyCard(h);
  const row = (await env.DB.prepare("SELECT draft_json FROM cards WHERE id = ?").bind(card.id).first<{ draft_json: string }>())!;
  const draft = JSON.parse(row.draft_json);
  draft.gifts = { items: [{ id: "g1", name: "Set pinggan", price: "100.00", url: "https://shopee.com.my/a", note: "" }, { id: "g2", name: "Peti sejuk", price: "900.00", url: "https://shopee.com.my/b", note: "" }] };
  draft.features.gifts = true;
  await env.DB.prepare("UPDATE cards SET status = 'paid', tier = 'full', draft_json = ? WHERE id = ?").bind(JSON.stringify(draft), card.id).run();
  for (const slot of ["g1", "g2"]) {
    const image = await h.upload(`/api/cards/${card.id}/assets`, { kind: "gift", slot }, webp(400, 400), card.cookie);
    expect(image.ok).toBe(true);
  }
  const preview = await h.call("POST", `/api/cards/${card.id}/preview`, {}, card.cookie);
  expect(preview.status, await preview.text()).toBe(202);
  await finishJob(h, (await claim(h)).id);
  expect((await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie)).status).toBe(202);
  const job = await claim(h);
  await finishJob(h, job.id);
  return { ...card, slug: job.slug };
}
const guest = (h: H, slug: string, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  h.app.request(`https://kad.test/api/g/${slug}${path}`, { method, headers: { "Content-Type": "application/json", "cf-connecting-ip": h.ip, ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }, env);
const admin = async (h: H) => { const email = `admin-${Math.random().toString(36).slice(2)}@example.com`; const cookie = await h.signIn(email); await grantTestAdmin(email); return cookie; };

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
    const raw = await env.DB.prepare("SELECT name, key_id FROM rsvps WHERE card_id = ?").bind(card.id).all();
    expect(raw.results.every(r => r.key_id === "test" && String(r.name).length > 32)).toBe(true);
    const data = await h.json(await h.call("GET", `/api/cards/${card.id}/guests`, undefined, card.cookie));
    const rows = data.rsvps.map((r: any) => ({ name: r.name, guests: r.guests })).sort((a: any,b: any) => a.name.localeCompare(b.name));
    expect(rows).toEqual([{ name: "Ramai", guests: 2 }, { name: "Tiada", guests: 0 }]);
    for (const bad of [{ name: "", attendance: "Hadir", guests: 1 }, { name: "A", attendance: "Mungkin", guests: 1 }, { name: "A", attendance: "Hadir", guests: "2" }, { name: "A", attendance: "Hadir", guests: 1, extra: 1 }, { name: "x".repeat(81), attendance: "Hadir", guests: 1 }]) {
      expect((await guest(h, card.slug, "POST", "/rsvps", bad)).status).toBe(400);
    }
    expect((await guest(h, card.slug, "POST", "/wishes", { name: "A", message: "x".repeat(181) })).status).toBe(400);
  });

  it("may say which family they are from, and cards that do not send it still work", async () => {
    const h = harness();
    const card = await liveCard(h);
    expect((await guest(h, card.slug, "POST", "/rsvps", { name: "Lelaki", attendance: "Hadir", guests: 2, side: "Lelaki" })).status).toBe(201);
    expect((await guest(h, card.slug, "POST", "/rsvps", { name: "Perempuan", attendance: "Tidak Hadir", guests: 0, side: "Perempuan" })).status).toBe(201);
    expect((await guest(h, card.slug, "POST", "/rsvps", { name: "Lama", attendance: "Hadir", guests: 1 })).status).toBe(201);   // a card published before sides existed
    const raw = await env.DB.prepare("SELECT name, key_id FROM rsvps WHERE card_id = ?").bind(card.id).all();
    expect(raw.results.every(r => r.key_id === "test" && String(r.name).length > 32)).toBe(true);
    const data = await h.json(await h.call("GET", `/api/cards/${card.id}/guests`, undefined, card.cookie));
    const rows = data.rsvps.map((r: any) => ({ name: r.name, side: r.side })).sort((a: any,b: any) => a.name.localeCompare(b.name));
    expect(rows).toEqual([{ name: "Lama", side: null }, { name: "Lelaki", side: "Lelaki" }, { name: "Perempuan", side: "Perempuan" }]);
    expect(await h.json(await guest(h, card.slug, "GET", "/rsvp-stats"))).toEqual({ guests: 3, attending: 2, notAttending: 1 });   // sides do not change the counts
    for (const side of ["lelaki", "Pengantin Lelaki", "", null, 1]) {
      const res = await guest(h, card.slug, "POST", "/rsvps", { name: "A", attendance: "Hadir", guests: 1, side });
      expect(res.status).toBe(400);
      expect(await h.json(res)).toEqual({ error: "invalid_input" });
    }
    const mine = await h.json(await h.call("GET", `/api/cards/${card.id}/guests`, undefined, card.cookie));
    expect(mine.rsvps.map((r: { name: string; side: string | null }) => [r.name, r.side]).sort()).toEqual([["Lama", null], ["Lelaki", "Lelaki"], ["Perempuan", "Perempuan"]]);
  });

  it("closes RSVP at midnight in the published event's time zone and keeps the totals readable", async () => {
    const h = harness();
    const card = await liveCard(h);
    const payload = { name: "Aisyah", attendance: "Hadir", guests: 2 };
    const cutoff = Date.parse("2027-05-15T00:00:00+08:00");
    h.clock.now = cutoff - 1;
    expect((await guest(h, card.slug, "POST", "/rsvps", payload)).status).toBe(201);

    await env.DB.prepare("UPDATE cards SET draft_json = json_set(draft_json, '$.date.start', ?) WHERE id = ?")
      .bind("2027-05-30T11:00:00+08:00", card.id).run();
    for (const now of [cutoff, cutoff + 86400000]) {
      h.clock.now = now;
      const closed = await guest(h, card.slug, "POST", "/rsvps", payload);
      expect(closed.status).toBe(409);
      expect(await h.json(closed)).toEqual({ error: "rsvp_closed" });
    }
    expect(await h.json(await guest(h, card.slug, "GET", "/rsvp-stats"))).toEqual({ guests: 2, attending: 1, notAttending: 0 });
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
    expect(claims).toEqual({ g1: [{ name: "Tetamu" }], g2: [{ name: "Tetamu" }, { name: "Tetamu" }] });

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
    for (const [kind, entry] of [["rsvps", mine.rsvps[0]], ["gifts", mine.gifts[0].claims[0]]]) {
      const path = `/api/cards/${card.id}/guests/${kind}/${entry.id}`;
      expect((await h.call("DELETE", path, undefined, other)).status).toBe(404);
      expect((await h.call("DELETE", path, undefined, card.cookie)).status).toBe(200);
      expect((await h.call("DELETE", path, undefined, card.cookie)).status).toBe(404);
    }
  });

  it("exports each list as a spreadsheet file that cannot run a guest's text as a formula", async () => {
    const h = harness();
    const card = await liveCard(h);
    await guest(h, card.slug, "POST", "/rsvps", { name: "=HYPERLINK(\"http://x\")", attendance: "Hadir", guests: 1 });
    await guest(h, card.slug, "POST", "/wishes", { name: "Siti", message: "Ucapan, dengan \"petikan\"" });
    await guest(h, card.slug, "POST", "/rsvps", { name: "Aisyah", attendance: "Hadir", guests: 2, side: "Perempuan" });
    await guest(h, card.slug, "POST", "/rsvps", { name: "Hafiz", attendance: "Hadir", guests: 1, side: "Lelaki" });
    const res = await h.call("GET", `/api/cards/${card.id}/guests.csv?kind=rsvps`, undefined, card.cookie);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    expect(res.headers.get("content-disposition")).toContain(`${card.slug}-rsvps.csv`);
    const text = await res.text();
    expect(text.startsWith("﻿\"Nama\",\"Kehadiran\",\"Pihak\",\"Bilangan tetamu\",\"Masa\"")).toBe(true);
    expect(text).toContain("\"'=HYPERLINK(\"\"http://x\"\")\",\"Hadir\",\"\",\"1\",");   // no side sent: an empty Pihak cell
    expect(text).toContain("\"Aisyah\",\"Hadir\",\"Pengantin Perempuan\",\"2\",");
    expect(text).toContain("\"Hafiz\",\"Hadir\",\"Pengantin Lelaki\",\"1\",");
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

it("migrates legacy names, rotates the key and refuses cross-card ciphertext", async () => {
  const { migrateGuestNames, guestKeys } = await import("../src/lib/guest-privacy");
  const card = await liveCard(harness());
  const id = crypto.randomUUID();
  await env.DB.prepare("INSERT INTO rsvps (id, card_id, name, attendance, guests, created_at) VALUES (?, ?, 'Aina', 'Hadir', 1, 1)").bind(id, card.id).run();
  const read = () => env.DB.prepare("SELECT id, name, key_id FROM rsvps WHERE id = ?").bind(id).first<{id: string; name: string; key_id: string | null}>();
  await migrateGuestNames(env);
  const old = (await read())!;
  expect(old.key_id).toBe("test");
  expect(old.name).not.toBe("Aina");
  await expect(guestKeys(env).open("rsvps", "another-card", old)).rejects.toThrow();
  const rotated = { ...env, GUEST_KEYS: JSON.stringify({ active: "next", keys: { test: btoa("x".repeat(32)), next: btoa("z".repeat(32)) } }) };
  await migrateGuestNames(rotated);
  const row = (await read())!;
  expect(row.key_id).toBe("next");
  expect(await guestKeys(rotated).open("rsvps", card.id, row)).toBe("Aina");
  await migrateGuestNames(rotated);
  expect(await read()).toEqual(row);
  expect(() => guestKeys({ ...env, GUEST_KEYS: "" })).toThrow("guest_keys_required");
});
