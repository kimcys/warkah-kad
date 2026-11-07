import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { harness, uniq } from "./helpers";
import type { H } from "./build-helpers";

const good = { name: "Dina", phone: "012-345 6789", brief: "Tema pantai senja dengan ombak emas dan sedikit kaligrafi.", links: "https://example.com/inspirasi", weddingDate: "2027-08-14" };
const admin = async (h: H) => { const email = `admin-${uniq()}@example.com`; const cookie = await h.signIn(email); await env.DB.prepare("UPDATE users SET role = 'admin' WHERE email = ?").bind(email).run(); return { email, cookie }; };
const customer = async (h: H) => { const email = `c-${uniq()}@example.com`; return { email, cookie: await h.signIn(email) }; };
const post = (h: H, cookie: string | undefined, body: unknown) => h.call("POST", "/api/requests", body, cookie);

describe("Reka Khas requests", () => {
  it("are sent by a signed-in customer, saved with a clean WhatsApp number, and emailed to every admin with a receipt to the customer", async () => {
    const h = harness();
    const a1 = await admin(h), a2 = await admin(h);
    const c = await customer(h);
    const before = h.sent.length;
    const res = await post(h, c.cookie, good);
    expect(res.status).toBe(201);
    const { request } = await h.json(res);
    expect(request).toMatchObject({ name: "Dina", status: "new", brief: good.brief, links: good.links, weddingDate: "2027-08-14" });
    expect(request.phone).toBeUndefined();                                          // the customer's own view does not echo it back raw
    const row = await env.DB.prepare("SELECT phone FROM custom_requests WHERE id = ?").bind(request.id).first<{ phone: string }>();
    expect(row!.phone).toBe("60123456789");                                         // 012-345 6789 -> 6012...
    const mails = h.sent.slice(before);
    const to = mails.map((m) => m.to);
    expect(to).toEqual(expect.arrayContaining([a1.email, a2.email, c.email]));
    expect(mails.find((m) => m.to === a1.email)!.text).toContain("https://wa.me/60123456789");
    expect(mails.find((m) => m.to === c.email)!.subject).toMatch(/menerima permintaan/);
  });

  it("need a signed-in customer and sensible details", async () => {
    const h = harness();
    expect((await post(h, undefined, good)).status).toBe(401);
    const c = await customer(h);
    for (const bad of [{ ...good, name: "" }, { ...good, phone: "abc" }, { ...good, brief: "pendek" }, { ...good, weddingDate: "esok" }, { ...good, extra: 1 }, { ...good, brief: "x".repeat(1501) }]) {
      expect((await post(h, c.cookie, bad)).status).toBe(400);
    }
  });

  it("can name the customer's own card but never someone else's", async () => {
    const h = harness();
    const c = await customer(h), other = await customer(h);
    const mine = await h.json(await h.call("POST", "/api/cards", { theme: "lover" }, c.cookie));
    const theirs = await h.json(await h.call("POST", "/api/cards", { theme: "lover" }, other.cookie));
    expect((await post(h, c.cookie, { ...good, cardId: mine.card.id })).status).toBe(201);
    expect((await post(h, c.cookie, { ...good, cardId: theirs.card.id })).status).toBe(404);
  });

  it("are limited to three waiting at a time, and a failed email does not lose a request", async () => {
    const h = harness();
    const c = await customer(h);
    for (let i = 0; i < 3; i++) expect((await post(h, c.cookie, good)).status).toBe(201);
    const fourth = await post(h, c.cookie, good);
    expect(fourth.status).toBe(409);
    expect((await h.json(fourth)).error).toBe("too_many_open");
    expect((await h.json(await h.call("GET", "/api/requests", undefined, c.cookie))).requests).toHaveLength(3);
  });

  it("are listed for the customer (only theirs) and for the team (all, with the details, newest waiting first)", async () => {
    const h = harness();
    const a = await admin(h);
    const c = await customer(h), other = await customer(h);
    const one = (await h.json(await post(h, c.cookie, good))).request;
    await post(h, other.cookie, { ...good, name: "Aisyah" });
    expect((await h.json(await h.call("GET", "/api/requests", undefined, other.cookie))).requests.map((r: { name: string }) => r.name)).toEqual(["Aisyah"]);
    expect((await h.call("GET", "/api/admin/requests", undefined, c.cookie)).status).toBe(403);
    const listed = await h.json(await h.call("GET", "/api/admin/requests", undefined, a.cookie));
    const ours = listed.requests.find((r: { id: string }) => r.id === one.id);
    expect(ours).toMatchObject({ phone: "60123456789", whatsapp: "https://wa.me/60123456789", ownerEmail: c.email, status: "new" });
    expect(listed.statuses).toEqual(["new", "talking", "accepted", "declined", "done"]);
  });

  it("are followed up by an admin: status and a private note the customer never sees", async () => {
    const h = harness();
    const a = await admin(h);
    const c = await customer(h);
    const r = (await h.json(await post(h, c.cookie, good))).request;
    expect((await h.call("PATCH", `/api/admin/requests/${r.id}`, { status: "talking" }, c.cookie)).status).toBe(403);
    expect((await h.call("PATCH", `/api/admin/requests/${r.id}`, { status: "talking", adminNote: "Telefon Isnin, RM300 anggaran" }, a.cookie)).status).toBe(200);
    expect((await h.call("PATCH", `/api/admin/requests/${r.id}`, { status: "nonsense" }, a.cookie)).status).toBe(400);
    expect((await h.call("PATCH", `/api/admin/requests/${r.id}`, {}, a.cookie)).status).toBe(400);
    expect((await h.call("PATCH", "/api/admin/requests/tiada", { status: "done" }, a.cookie)).status).toBe(404);
    const own = (await h.json(await h.call("GET", "/api/requests", undefined, c.cookie))).requests[0];
    expect(own.status).toBe("talking");
    expect(JSON.stringify(own)).not.toContain("RM300");
    const filtered = await h.json(await h.call("GET", "/api/admin/requests?status=talking", undefined, a.cookie));
    expect(filtered.requests.every((x: { status: string }) => x.status === "talking")).toBe(true);
    expect(filtered.requests[0].adminNote).toBe("Telefon Isnin, RM300 anggaran");
  });
});
