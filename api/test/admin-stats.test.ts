import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { grantTestAdmin, harness, uniq } from "./helpers";
import { mytDay } from "../src/lib/admin-stats";

// The staff dashboard counts. The test database is shared by every file, so each check compares before and after.
describe("admin stats", () => {
  it("is for admins only", async () => {
    const h = harness();
    const cookie = await h.signIn(`cust-${uniq()}@example.com`);
    expect((await h.call("GET", "/api/admin/stats", undefined, cookie)).status).toBe(403);
    expect((await h.call("GET", "/api/admin/stats")).status).toBe(401);
  });

  it("counts sign-ups, cards and real sales by Malaysian day, never test payments", async () => {
    const h = harness();
    const staff = `staff-${uniq()}@example.com`;
    const admin = await h.signIn(staff);
    await grantTestAdmin(staff);
    const before = await h.json(await h.call("GET", "/api/admin/stats", undefined, admin));
    expect(before.days).toHaveLength(30);
    expect(before.to).toBe(mytDay(h.clock.now));

    const owner = await h.signIn(`own-${uniq()}@example.com`);
    const made = await h.json(await h.call("POST", "/api/cards", { theme: "lover" }, owner));
    const id = made.card.id as string;
    const now = h.clock.now;
    const pay = (pid: string, kind: string, sen: number, test: number, proof = "preparing") => env.DB.prepare(
      `INSERT INTO payments (id, card_id, user_id, kind, tier, size, amount_sen, status, provider, created_at, paid_at, test_mode, proof_state)
       SELECT ?1, id, owner_user_id, ?2, CASE WHEN ?2 = 'card' THEN 'basic' END, CASE WHEN ?2 != 'card' THEN 'A6' END, ?3, 'paid', 'chip', ?4, ?4, ?5, ?6 FROM cards WHERE id = ?7`
    ).bind(pid, kind, sen, now, test, proof, id).run();
    await pay(`p-${uniq()}`, "card", 3900, 0);
    await pay(`p-${uniq()}`, "pdf", 1500, 0);
    await pay(`p-${uniq()}`, "card", 5900, 1);   // a test payment: not a sale

    const after = await h.json(await h.call("GET", "/api/admin/stats", undefined, admin));
    expect(after.totals.signups - before.totals.signups).toBe(1);   // the owner; the admin is not a customer
    expect(after.totals.created - before.totals.created).toBe(1);
    expect(after.series.cards.at(-1) - before.series.cards.at(-1)).toBe(1);
    expect(after.totals.todaySen - before.totals.todaySen).toBe(5400);
    expect(after.sales.card.sen - before.sales.card.sen).toBe(3900);
    expect(after.sales.pdf.orders - before.sales.pdf.orders).toBe(1);
    expect(after.series.revenueSen.at(-1) - before.series.revenueSen.at(-1)).toBe(5400);
    expect(after.queue.draftToSend - before.queue.draftToSend).toBe(1);   // the PDF's draft is still to be sent
    expect(after.funnel.digital.created - before.funnel.digital.created).toBe(1);
  });
});
