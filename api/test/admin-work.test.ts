import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { grantTestAdmin, harness, uniq } from "./helpers";
import { addWorkingDays, dueState, leadScore, workingDaysBetween } from "../src/lib/admin-work";

// The staff screen's Kerja, Prospek and Analitik. The test database is shared by every file, so each check looks at its own rows
// (or compares before and after). The clock is frozen at 1_800_000_000_000: Friday 15 January 2027, 16:00 in Malaysia.
const DAY = 86_400_000;
const NOW = 1_800_000_000_000;

async function setup() {
  const h = harness();
  const staff = `staff-${uniq()}@example.com`;
  const admin = await h.signIn(staff);
  await grantTestAdmin(staff);
  return { h, admin };
}

async function newCard(h: ReturnType<typeof harness>, cookie: string, product = "digital") {
  const made = await h.json(await h.call("POST", "/api/cards", { theme: "lover", ...(product === "digital" ? {} : { product }) }, cookie));
  return made.card.id as string;
}

let n = 0;
/** A payment row for a card, as the checkout and CHIP would leave it. */
async function pay(card: string, o: { kind: string; status?: string; paidAt?: number | null; createdAt?: number; test?: number; proof?: string; amendments?: number; delivered?: number | null; sen?: number; quantity?: number; proofJson?: object | null; tier?: string }) {
  const id = `pw-${uniq()}-${++n}`;
  const paid = (o.status ?? "paid") === "paid";
  await env.DB.prepare(
    `INSERT INTO payments (id, card_id, user_id, kind, tier, size, quantity, delivery_json, amount_sen, status, provider, created_at, paid_at, test_mode, proof_state, amendments, delivered_at, proof_json)
     SELECT ?1, id, owner_user_id, ?2, ?3, CASE WHEN ?2 != 'card' THEN 'A6' END, ?4, ?5, ?6, ?7, 'chip', ?8, ?9, ?10, ?11, ?12, ?13, ?14 FROM cards WHERE id = ?15`
  ).bind(id, o.kind, o.kind === "card" ? o.tier ?? "basic" : null, o.kind === "print" ? o.quantity ?? 100 : null,
    o.kind === "print" ? JSON.stringify({ name: "Aiman", phone: "012-345 6789", address: "1 Jalan Satu", postcode: "40000", city: "Shah Alam", state: "Selangor" }) : null,
    o.sen ?? 1500, o.status ?? "paid", o.createdAt ?? (o.paidAt ?? NOW), paid ? (o.paidAt ?? NOW) : null, o.test ?? 0, o.proof ?? "preparing", o.amendments ?? 0, o.delivered ?? null,
    o.proofJson === null ? null : JSON.stringify(o.proofJson ?? { whatsapp: "0123456789", couple: { groom: { short: "Aiman" }, bride: { short: "Alyana" } } }), card).run();
  return id;
}

describe("working days", () => {
  it("counts Malaysian Monday to Friday after the day of payment", () => {
    const fri = NOW;   // Friday 16:00 MYT
    expect(workingDaysBetween(fri, fri)).toBe(0);
    expect(workingDaysBetween(fri, fri + DAY)).toBe(0);         // Saturday
    expect(workingDaysBetween(fri, fri + 3 * DAY)).toBe(1);     // Monday
    expect(workingDaysBetween(fri, fri + 7 * DAY)).toBe(5);     // the next Friday
    expect(workingDaysBetween(fri - 15 * 3_600_000, fri)).toBe(0);  // 01:00 Friday in Malaysia (Thursday in UTC): the same Malaysian day
    expect(workingDaysBetween(fri - 17 * 3_600_000, fri)).toBe(1);  // 23:00 Thursday in Malaysia: Friday has passed
    expect(new Date(addWorkingDays(fri, 5) + 8 * 3_600_000).toISOString().slice(0, 10)).toBe("2027-01-22");
  });

  it("is overdue past the last promised day and due soon on the last two", () => {
    expect(dueState("pdf", NOW - 7 * DAY, NOW)).toMatchObject({ age: 5, min: 3, max: 5, due: "soon" });   // the last promised day (3 to 5)
    expect(dueState("pdf", NOW - 8 * DAY, NOW)).toMatchObject({ age: 6, due: "overdue" });
    expect(dueState("pdf", NOW - 4 * DAY, NOW)).toMatchObject({ age: 4, due: "soon" });
    expect(dueState("pdf", NOW - 3 * DAY, NOW)).toMatchObject({ age: 3, due: "ok" });
    expect(dueState("print", NOW - 10 * DAY, NOW)).toMatchObject({ age: 8, due: "soon" });   // 5 to 8 for printed cards
    expect(dueState("print", NOW - 11 * DAY, NOW)).toMatchObject({ age: 9, due: "overdue" });
    expect(dueState("video", NOW - 30 * DAY, NOW, true).due).toBe("test");
    // days the customer kept a draft do not count, and the clock stops while they have it
    expect(dueState("pdf", NOW - 8 * DAY, NOW, false, 2)).toMatchObject({ age: 4, due: "soon", waitDays: 2 });
    expect(dueState("pdf", NOW - 8 * DAY, NOW, false, 0, NOW - 3 * DAY)).toMatchObject({ age: 3, due: "waiting", paused: true });
  });
});

describe("admin work, leads and stats are staff only", () => {
  it("refuses customers (403) and the signed out (401)", async () => {
    const h = harness();
    const cookie = await h.signIn(`cust-${uniq()}@example.com`);
    for (const [method, path] of [["GET", "/api/admin/work"], ["GET", "/api/admin/leads"], ["GET", "/api/admin/leads?filter=all"], ["GET", "/api/admin/stats?days=7"],
      ["POST", "/api/admin/leads/export"], ["POST", "/api/admin/leads/u1/contact"]] as const) {
      expect((await h.call(method, path, method === "POST" ? {} : undefined, cookie)).status, path).toBe(403);
      expect((await h.call(method, path, method === "POST" ? {} : undefined)).status, path).toBe(401);
    }
  });
});

describe("Kerja: the paid work queue", () => {
  it("lists every paid order not yet delivered, oldest first, with its next step and how late it is", async () => {
    const { h, admin } = await setup();
    const before = await h.json(await h.call("GET", "/api/admin/work", undefined, admin));
    const owner = await h.signIn(`own-${uniq()}@example.com`);
    const pdfCard = await newCard(h, owner, "pdf"), printCard = await newCard(h, owner, "print"), videoCard = await newCard(h, owner, "video");
    const late = await pay(pdfCard, { kind: "pdf", paidAt: NOW - 8 * DAY });                              // 6 working days: overdue
    const posted = await pay(printCard, { kind: "print", paidAt: NOW - 3 * DAY, proof: "approved", sen: 12500 });   // approved: post it
    const waiting = await pay(videoCard, { kind: "video", paidAt: NOW - 4 * DAY, proof: "sent", amendments: 1, sen: 2900 });   // 4: due soon
    const done = await pay(pdfCard, { kind: "pdf", paidAt: NOW - 9 * DAY, proof: "approved", delivered: NOW - DAY });
    const pending = await pay(pdfCard, { kind: "pdf", status: "pending", createdAt: NOW - 2 * DAY });
    const test = await pay(videoCard, { kind: "video", paidAt: NOW - 20 * DAY, test: 1 });
    const legacy = await pay(pdfCard, { kind: "pdf", paidAt: NOW - DAY, proofJson: null });             // from before drafts: upload directly

    const work = await h.json(await h.call("GET", "/api/admin/work", undefined, admin));
    const mine = work.queue.filter((x: any) => [pdfCard, printCard, videoCard].includes(x.cardId));
    expect(mine.map((x: any) => x.id)).toEqual([late, waiting, posted, legacy, test]);   // real orders oldest first; test orders last
    expect(mine.map((x: any) => x.id)).not.toContain(done);
    expect(mine.map((x: any) => x.id)).not.toContain(pending);
    const by = Object.fromEntries(mine.map((x: any) => [x.id, x]));
    expect(by[late]).toMatchObject({ kind: "pdf", due: "overdue", age: 6, max: 5, next: "send", proofState: "preparing", names: "Aiman & Alyana", whatsapp: "***6789", amountSen: 1500 });
    expect(by[waiting]).toMatchObject({ kind: "video", due: "soon", age: 4, next: "approve", amendments: 1 });
    expect(by[posted]).toMatchObject({ kind: "print", due: "ok", next: "post", quantity: 100, size: "A6", state: "Selangor" });
    expect(by[legacy]).toMatchObject({ next: "upload", hasProof: false });
    expect(by[test]).toMatchObject({ test: true, due: "test" });
    expect(JSON.stringify(mine)).not.toContain("Jalan Satu");     // the address stays behind the explicit reveal
    expect(JSON.stringify(mine)).not.toContain("0123456789");
    expect(mine[0].email).toMatch(/^o\*\*\*@example\.com$/);

    // counters: real orders only
    expect(work.counts.total - before.counts.total).toBe(4);
    expect(work.counts.overdue - before.counts.overdue).toBe(1);
    expect(work.counts.soon - before.counts.soon).toBe(1);
    expect(work.counts.withCustomer - before.counts.withCustomer).toBe(1);
    expect(work.counts.toDeliver - before.counts.toDeliver).toBe(2);   // the approved print and the legacy PDF
    expect(work.counts.byKind.pdf - before.counts.byKind.pdf).toBe(2);
    expect(work.counts.test - before.counts.test).toBe(1);
    expect(work.promise.print).toEqual({ min: 5, max: 8 });
  });

  it("shows paid website cards not yet published, failed payments, failed builds and cards about to be removed", async () => {
    const { h, admin } = await setup();
    const owner = await h.signIn(`own-${uniq()}@example.com`);
    const site = await newCard(h, owner);
    await pay(site, { kind: "card", sen: 3900, paidAt: NOW - 2 * DAY });
    await env.DB.prepare("UPDATE cards SET status = 'paid' WHERE id = ?").bind(site).run();
    const tried = await newCard(h, owner);
    const failed = await pay(tried, { kind: "card", status: "failed", createdAt: NOW - 2 * DAY, sen: 5900 });
    const testFail = await pay(tried, { kind: "card", status: "failed", createdAt: NOW - DAY, test: 1 });
    const fixed = await newCard(h, owner);
    const resolved = await pay(fixed, { kind: "card", status: "failed", createdAt: NOW - 3 * DAY });
    await pay(fixed, { kind: "card", paidAt: NOW - 2 * DAY });   // they paid after all
    const old = await pay(tried, { kind: "card", status: "failed", createdAt: NOW - 9 * DAY });
    await env.DB.prepare("INSERT INTO card_jobs (id, card_id, kind, state, error, attempts, created_at, finished_at) VALUES (?, ?, 'preview', 'failed', 'theme crashed', 3, ?, ?)")
      .bind(`job-${uniq()}`, tried, NOW - 3600_000, NOW - 3000_000).run();
    const ending = await newCard(h, owner);
    const eventDay = new Date(NOW - 56 * DAY).toISOString();   // removal is the end of the 60th day after the event: in 5 days
    await env.DB.prepare("UPDATE cards SET draft_json = json_set(draft_json, '$.date.start', ?) WHERE id = ?").bind(eventDay, ending).run();

    const work = await h.json(await h.call("GET", "/api/admin/work", undefined, admin));
    expect(work.websites.find((x: any) => x.cardId === site)).toMatchObject({ tier: "basic", days: 2 });
    const payIds = work.other.payments.map((p: any) => p.id);
    expect(payIds).toContain(failed);
    expect(payIds).not.toContain(testFail);
    expect(payIds).not.toContain(resolved);
    expect(payIds).not.toContain(old);
    expect(work.other.builds.find((b: any) => b.cardId === tried)).toMatchObject({ kind: "preview", error: "theme crashed", attempts: 3 });
    const removal = work.other.removals.find((r: any) => r.cardId === ending);
    expect(removal).toMatchObject({ reason: "event", noticeSent: false });
    expect(removal.at - NOW).toBeGreaterThan(4 * DAY);
    expect(removal.at - NOW).toBeLessThan(6 * DAY);
    expect(work.live).toHaveProperty("outdated");
  });
});

describe("Prospek: leads", () => {
  async function findLeads(h: ReturnType<typeof harness>, admin: string, query: string) {
    const out: any[] = [];
    for (let offset = 0; offset < 2000; offset += 50) {
      const page = await h.json(await h.call("GET", `/api/admin/leads?${query}&limit=50&offset=${offset}`, undefined, admin));
      out.push(...page.leads);
      if (offset + 50 >= page.total) return { list: out, page };
    }
    return { list: out, page: null };
  }

  it("ranks unpaid cards by checkout, preview and progress, and leaves paid cards and test payments out", async () => {
    const { h, admin } = await setup();
    const keen = `keen-${uniq()}@example.com`, browsing = `browse-${uniq()}@example.com`, buyer = `buyer-${uniq()}@example.com`, tester = `tester-${uniq()}@example.com`;
    const keenCard = await newCard(h, await h.signIn(keen));
    const browseCard = await newCard(h, await h.signIn(browsing));
    const boughtCard = await newCard(h, await h.signIn(buyer));
    const testCard = await newCard(h, await h.signIn(tester));
    await pay(keenCard, { kind: "card", status: "pending", createdAt: NOW - DAY, sen: 5900, tier: "full" });
    await env.DB.prepare("UPDATE cards SET preview_token = ?, preview_expires = ?, draft_json = json_set(draft_json, '$.date.start', ?) WHERE id = ?")
      .bind(`tok-${uniq()}`, NOW + 5 * DAY, new Date(NOW + 30 * DAY).toISOString(), keenCard).run();
    await pay(boughtCard, { kind: "card", paidAt: NOW - DAY });
    await env.DB.prepare("UPDATE cards SET status = 'paid' WHERE id = ?").bind(boughtCard).run();
    await pay(testCard, { kind: "card", status: "pending", createdAt: NOW - DAY, test: 1 });   // a test checkout is not interest

    const { list } = await findLeads(h, admin, "filter=all");
    const ids = list.flatMap((a: any) => a.cards.map((c: any) => c.cardId));
    expect(ids).toContain(keenCard);
    expect(ids).toContain(browseCard);
    expect(ids).not.toContain(boughtCard);
    const keenAt = ids.indexOf(keenCard), browseAt = ids.indexOf(browseCard);
    expect(keenAt).toBeLessThan(browseAt);
    const lead = list.find((a: any) => a.cards.some((c: any) => c.cardId === keenCard));
    expect(lead.email).toMatch(/^k\*\*\*@example\.com$/);
    expect(lead.cards[0]).toMatchObject({ previewed: true, previewRecent: true, hot: true, stage: "checkout", valueSen: 5900, eventInDays: 30 });
    expect(lead.cards[0].progress).toBeGreaterThan(0);
    const testLead = list.find((a: any) => a.cards.some((c: any) => c.cardId === testCard));
    expect(testLead.cards[0]).toMatchObject({ checkoutAt: null, hot: false });

    const hot = (await findLeads(h, admin, "filter=hot")).list.flatMap((a: any) => a.cards.map((c: any) => c.cardId));
    expect(hot).toContain(keenCard);
    expect(hot).not.toContain(browseCard);
    const soon = (await findLeads(h, admin, "filter=soon&sort=event")).list.flatMap((a: any) => a.cards.map((c: any) => c.cardId));
    expect(soon).toContain(keenCard);
    expect(soon).not.toContain(browseCard);

    // the address itself only on request, and the spreadsheet only for staff who signed in again lately
    const contact = await h.json(await h.call("POST", `/api/admin/leads/${lead.userId}/contact`, {}, admin));
    expect(contact.email).toBe(keen);
  });

  it("scores a checkout above a preview above a bare start, and an event that has passed low", () => {
    const base = { cardId: "c", slug: "s", names: "", theme: null, product: "digital", tier: "basic", lang: "ms", progress: 40, complete: false, previewed: false, previewRecent: false,
      checkoutAt: null as number | null, failedAt: null as number | null, event: null, eventInDays: null as number | null, updatedAt: NOW - 10 * DAY, createdAt: NOW - 20 * DAY, valueSen: 3900, estimate: false };
    const bare = leadScore(base, NOW), preview = leadScore({ ...base, previewed: true, previewRecent: true }, NOW), checkout = leadScore({ ...base, checkoutAt: NOW - DAY }, NOW);
    expect(checkout.score).toBeGreaterThan(preview.score);
    expect(preview.score).toBeGreaterThan(bare.score);
    expect(leadScore({ ...base, eventInDays: -3 }, NOW).score).toBeLessThan(bare.score);
    expect(leadScore({ ...base, failedAt: NOW - DAY, checkoutAt: NOW - 2 * DAY }, NOW)).toMatchObject({ stage: "failed", hot: true });
  });

  it("exports a CSV that a spreadsheet cannot run", async () => {
    const { h, admin } = await setup();
    const owner = `csv-${uniq()}@example.com`;
    const card = await newCard(h, await h.signIn(owner));
    await env.DB.prepare("UPDATE cards SET draft_json = json_set(draft_json, '$.couple.groom.short', '=HYPERLINK(1)') WHERE id = ?").bind(card).run();
    const res = await h.call("POST", "/api/admin/leads/export?filter=all", {}, admin);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/csv");
    const text = await res.text();
    expect(text).toContain(owner);
    expect(text).toContain(`"'=HYPERLINK(1)`);
    expect(text).not.toMatch(/(^|,)"=HYPERLINK/m);
  });
});

describe("Analitik: stats by period", () => {
  it("answers 7, 30, 90 days and all time, and never counts test payments", async () => {
    const { h, admin } = await setup();
    const get = async (q: string) => h.json(await h.call("GET", `/api/admin/stats${q}`, undefined, admin));
    const [b7, b30, b90, ball] = await Promise.all([get("?days=7"), get("?days=30"), get("?days=90"), get("?days=all")]);
    expect(b7.days).toHaveLength(7);
    expect(b30.days).toHaveLength(30);
    expect((await get("")).days).toHaveLength(30);
    expect(b90.days).toHaveLength(90);
    expect(["day", "month"]).toContain(ball.bucket);

    const owner = await h.signIn(`stat-${uniq()}@example.com`);
    const card = await newCard(h, owner, "pdf");
    await pay(card, { kind: "pdf", paidAt: NOW - 20 * DAY, sen: 1500, proof: "approved", delivered: NOW - 14 * DAY });   // 4 working days: on time
    await pay(card, { kind: "pdf", paidAt: NOW - DAY, sen: 1500 });
    await pay(card, { kind: "pdf", paidAt: NOW - DAY, sen: 9900, test: 1 });
    await pay(card, { kind: "pdf", status: "failed", createdAt: NOW - DAY });
    await pay(card, { kind: "pdf", status: "failed", createdAt: NOW - DAY, test: 1 });
    const site = await newCard(h, owner);
    await pay(site, { kind: "card", tier: "full", paidAt: NOW - 2 * DAY, sen: 5900 });

    const [a7, a30, a90, aall] = await Promise.all([get("?days=7"), get("?days=30"), get("?days=90"), get("?days=all")]);
    expect(a7.totals.windowSen - b7.totals.windowSen).toBe(1500 + 5900);
    expect(a30.totals.windowSen - b30.totals.windowSen).toBe(1500 + 1500 + 5900);
    expect(a90.totals.windowSen - b90.totals.windowSen).toBe(1500 + 1500 + 5900);
    expect(aall.totals.windowSen - ball.totals.windowSen).toBe(1500 + 1500 + 5900);
    expect(a30.totals.windowOrders - b30.totals.windowOrders).toBe(3);
    expect(a30.tiers.full.sen - b30.tiers.full.sen).toBe(5900);
    expect(a7.sales.pdf.sen - b7.sales.pdf.sen).toBe(1500);
    expect(a7.payments.failed - b7.payments.failed).toBe(1);   // the test failure is not counted
    expect(a7.payments.paid - b7.payments.paid).toBe(2);
    expect(a30.delivery.pdf.n - b30.delivery.pdf.n).toBe(1);
    expect(a30.delivery.pdf.onTimePct).not.toBeNull();
    expect(a7.journey.signups - b7.journey.signups).toBe(1);   // the owner signed up now; staff are not customers
    expect(a7.journey.paid - b7.journey.paid).toBe(1);
    expect(a7.journey.paid).toBeLessThanOrEqual(a7.journey.checkout);
    expect(a7.journey.checkout).toBeLessThanOrEqual(a7.journey.created);
    expect(a7.designs.find((d: any) => d.theme === "lover")?.created - (b7.designs.find((d: any) => d.theme === "lover")?.created ?? 0)).toBe(2);
    expect(a7.events).toHaveLength(12);
    expect(a7.languages.length).toBeGreaterThan(0);
  });
});
