import { grantTestAdmin } from "./helpers";
import { PRINT_CARDS, MY_STATES, printPriceSen } from "../../shared/print-prices.js";
import { env } from "cloudflare:test";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readyCard } from "./build-helpers";
import { harness, uniq } from "./helpers";

type H = ReturnType<typeof harness>;

// The Worker with CHIP keys (the real gateway is replaced by a fake fetch), and with the local pretend mode.
const chipEnv = { ...env, CHIP_SECRET_KEY: "test-secret", CHIP_BRAND_ID: "brand-1", PAYMENT_MODE: "test" };
const fakeEnv = { ...env, PAYMENT_MODE: "fake", PUBLIC_ORIGIN: "http://localhost:8787" };   // the pretend gateway exists on a local site only
const offEnv = { ...env, PAYMENT_MODE: "", CHIP_SECRET_KEY: "", CHIP_BRAND_ID: "" };
const call = (h: H, e: object, method: string, path: string, body?: unknown, cookie?: string, headers: Record<string, string> = {}) =>
  h.app.request(`https://kad.test${path}`, { method, headers: { "Content-Type": "application/json", "cf-connecting-ip": h.ip, ...(cookie ? { Cookie: cookie, Origin: "https://kad.test" } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) }, e);

/** A pretend CHIP: purchases it made, and the status each one reports. */
function chip(test = true) {
  const made: any[] = [];
  const state = new Map<string, { status: string; total: number }>();
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    expect(init?.headers?.Authorization ?? new Headers(init?.headers).get("Authorization")).toBe("Bearer test-secret");
    if (url.endsWith("/purchases/") && init?.method === "POST") {
      const body = JSON.parse(init.body);
      const id = `pur_${made.length + 1}_${uniq()}`;
      made.push({ id, ...body });
      state.set(id, { status: "created", total: body.purchase.products[0].price });
      return Response.json({ id, is_test: test, checkout_url: `https://gate.chip-in.asia/p/${id}/`, status: "created" }, { status: 201 });
    }
    const m = url.match(/\/purchases\/([^/]+)\/$/);
    if (m) {
      const s = state.get(m[1]);
      if (!s) return Response.json({ detail: "Not found" }, { status: 404 });
      return Response.json({ id: m[1], status: s.status, is_test: test, purchase: { total: s.total, currency: "MYR" } });
    }
    throw new Error(`unexpected fetch ${url}`);
  });
  return { made, state, spy };
}

afterEach(() => vi.restoreAllMocks());

async function draftCard(h: H) {
  const email = `pay-${uniq()}@example.com`;
  const cookie = await h.signIn(email);
  const made = await h.json(await h.call("POST", "/api/cards", { theme: "lover" }, cookie));
  return { id: made.card.id as string, cookie, email };
}
const cardRow = (id: string) => env.DB.prepare("SELECT tier, status FROM cards WHERE id = ?").bind(id).first<{ tier: string; status: string }>();

describe("payments: setup", () => {
  it("says when online payment is off, and refuses a checkout then", async () => {
    const h = harness();
    const { id, cookie } = await draftCard(h);
    const info = await h.json(await call(h, offEnv, "GET", `/api/cards/${id}/payments`, undefined, cookie));
    expect(info.online).toBe(false);
    expect(info.prices).toMatchObject({ basic: 3900, full: 5900, pdf: 1500 });
    const res = await call(h, offEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "basic" }, cookie);
    expect(res.status).toBe(503);
    expect((await h.json(res)).error).toBe("payment_unavailable");
  });

  it("refuses a test purchase in production", async () => {
    const h = harness();
    chip(true);
    const { id, cookie } = await readyCard(h);
    const res = await call(h, { ...chipEnv, PAYMENT_MODE: "live" }, "POST", `/api/cards/${id}/checkout`, {kind:"pdf",size:"A6",whatsapp:"0123456789"}, cookie);
    expect(res.status).toBe(503);
  });

  it("rejects a live checkout in test mode", async () => {
    const h = harness();
    chip(false);
    const { id, cookie } = await draftCard(h);
    const info = await h.json(await call(h, chipEnv, "GET", `/api/cards/${id}/payments`, undefined, cookie));
    expect(info.test).toBe(true);
    expect((await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "basic" }, cookie)).status).toBe(503);
  });

  it("needs the owner, and a valid body", async () => {
    const h = harness();
    const { id } = await draftCard(h);
    const other = await h.signIn(`x-${uniq()}@example.com`);
    expect((await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "full" })).status).toBe(401);
    expect((await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "full" }, other)).status).toBe(404);
    const { cookie } = await draftCard(h);
    const mine = (await h.json(await h.call("GET", "/api/cards", undefined, cookie))).cards[0].id;
    expect((await call(h, chipEnv, "POST", `/api/cards/${mine}/checkout`, { kind: "card", tier: "custom" }, cookie)).status).toBe(400);
    expect((await call(h, chipEnv, "POST", `/api/cards/${mine}/checkout`, { kind: "pdf", size: "A4" }, cookie)).status).toBe(400);
  });
});

describe("payments: the website card's package through CHIP", () => {
  it("creates a CHIP purchase for the package's price, and activates the card only once CHIP says paid", async () => {
    const h = harness();
    const gw = chip();
    const { id, cookie, email } = await draftCard(h);
    const res = await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "full" }, cookie);
    expect(res.status).toBe(201);
    const out = await h.json(res);
    expect(out.checkoutUrl).toMatch(/^https:\/\/gate\.chip-in\.asia\/p\//);
    expect(gw.made).toHaveLength(1);
    const sent = gw.made[0];
    expect(sent.brand_id).toBe("brand-1");
    expect(sent.client.email).toBe(email);
    expect(sent.purchase.currency).toBe("MYR");
    expect(sent.purchase.products[0].price).toBe(5900);
    expect(sent.reference).toBe(out.payment.id);
    expect(sent.success_redirect).toBe(`https://kad.test/app/cards/${id}/bayaran/${out.payment.id}?r=ok`);
    expect(sent.success_callback).toBe("https://kad.test/api/payments/chip/callback");

    // asking again within half an hour offers the same payment page
    const again = await h.json(await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "full" }, cookie));
    expect(again.payment.id).toBe(out.payment.id);
    expect(gw.made).toHaveLength(1);

    // the return page while CHIP has not seen money: still pending, card still a draft
    let st = await h.json(await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie));
    expect(st.payment.status).toBe("pending");
    expect((await cardRow(id))?.status).toBe("draft");

    // a forged callback for a purchase CHIP has not marked paid changes nothing
    await call(h, chipEnv, "POST", "/api/payments/chip/callback", { id: gw.made.length && [...gw.state.keys()][0], status: "paid" }, undefined, { Origin: "https://evil.example" });
    expect((await cardRow(id))?.status).toBe("draft");

    // CHIP marks it paid, then calls back (from its own servers: another origin, no cookie)
    const pid = [...gw.state.keys()][0];
    gw.state.get(pid)!.status = "paid";
    const cb = await call(h, chipEnv, "POST", "/api/payments/chip/callback", { id: pid, event_type: "purchase.paid" }, undefined, { Origin: "https://gate.chip-in.asia" });
    expect(cb.status).toBe(200);
    expect(await cardRow(id)).toEqual({ tier: "full", status: "paid" });
    st = await h.json(await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie));
    expect(st.payment).toMatchObject({ status: "paid", amountRM: 59, tier: "full" });
    // the callback may come twice: nothing happens the second time
    expect((await call(h, chipEnv, "POST", "/api/payments/chip/callback", { id: pid }, undefined)).status).toBe(200);
    // paid Premium: nothing more to buy
    expect((await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "full" }, cookie)).status).toBe(409);
  });

  it("refuses a payment whose amount does not match, and records a cancelled one", async () => {
    const h = harness();
    const gw = chip();
    const { id, cookie } = await draftCard(h);
    const out = await h.json(await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "basic" }, cookie));
    const pid = [...gw.state.keys()][0];
    gw.state.set(pid, { status: "paid", total: 100 });     // paid, but not the price
    const st = await h.json(await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie));
    expect(st.payment.status).toBe("failed");
    expect((await cardRow(id))?.status).toBe("draft");

    const out2 = await h.json(await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "basic" }, cookie));
    expect(out2.payment.id).not.toBe(out.payment.id);
    gw.state.get([...gw.state.keys()][1])!.status = "expired";
    const st2 = await h.json(await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out2.payment.id}`, undefined, cookie));
    expect(st2.payment.status).toBe("cancelled");
  });

  it("charges the difference to move a paid Asas card up to Premium, and keeps a live card live", async () => {
    const h = harness();
    const gw = chip();
    const { id, cookie } = await draftCard(h);
    await env.DB.prepare("UPDATE cards SET tier = 'basic', status = 'live' WHERE id = ?").bind(id).run();
    const info = await h.json(await call(h, chipEnv, "GET", `/api/cards/${id}/payments`, undefined, cookie));
    expect(info.prices.upgrade).toBe(2000);
    expect((await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "basic" }, cookie)).status).toBe(409);
    const out = await h.json(await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "full" }, cookie));
    expect(gw.made[0].purchase.products[0].price).toBe(2000);
    gw.state.get([...gw.state.keys()][0])!.status = "paid";
    await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie);
    expect(await cardRow(id)).toEqual({ tier: "full", status: "live" });
  });

  it("answers 503 and fails the payment when CHIP refuses the purchase", async () => {
    const h = harness();
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({ brand_id: ["Invalid"] }, { status: 400 }));
    const { id, cookie } = await draftCard(h);
    const res = await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "basic" }, cookie);
    expect(res.status).toBe(503);
    const row = await env.DB.prepare("SELECT status FROM payments WHERE card_id = ?").bind(id).first<{ status: string }>();
    expect(row?.status).toBe("failed");
  });
});

describe("payments: the PDF", () => {
  it("needs a complete card; is bought for RM15, then staff upload the file and the owner downloads it", async () => {
    const h = harness();
    const liveEnv = { ...chipEnv, PAYMENT_MODE: "live" };
    const gw = chip(false);
    const draft = await draftCard(h);
    expect((await call(h, liveEnv, "POST", `/api/cards/${draft.id}/checkout`, { kind: "pdf", size: "A6", whatsapp: "0123456789" }, draft.cookie)).status).toBe(409);

    const { id, cookie } = await readyCard(h);
    expect((await call(h, liveEnv, "POST", `/api/cards/${id}/checkout`, { kind: "pdf", size: "A5", whatsapp: "0123456789" }, cookie)).status).toBe(400);
    expect((await call(h, liveEnv, "POST", `/api/cards/${id}/checkout`, { kind: "pdf", size: "A6" }, cookie)).status).toBe(400);
    const out = await h.json(await call(h, liveEnv, "POST", `/api/cards/${id}/checkout`, { kind: "pdf", size: "A6", whatsapp: "0123456789" }, cookie));
    expect(gw.made[0].purchase.products[0]).toMatchObject({ price: 1500 });
    expect(gw.made[0].purchase.products[0].name).toContain("A6");
    gw.state.get([...gw.state.keys()][0])!.status = "paid";
    const st = await h.json(await call(h, liveEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie));
    expect(st.payment).toMatchObject({ status: "paid", kind: "pdf", size: "A6", delivered: false });
    expect((await cardRow(id))?.status).toBe("draft");   // a PDF does not pay for the website card

    // nothing to download yet
    expect((await call(h, liveEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}/pdf`, undefined, cookie)).status).toBe(404);

    // staff: the open PDF orders, and the upload (only a PDF)
    const staff = `adm-${uniq()}@example.com`;
    const sc = await h.signIn(staff);
    await grantTestAdmin(staff);
    expect((await call(h, liveEnv, "GET", "/api/admin/payments?kind=pdf&open=1", undefined, cookie)).status).toBe(403);
    const list = await h.json(await call(h, liveEnv, "GET", "/api/admin/payments?kind=pdf&open=1", undefined, sc));
    expect(list.payments.map((p: any) => p.id)).toContain(out.payment.id);
    const put = (body: Uint8Array, c = sc) => h.app.request(`https://kad.test/api/admin/payments/${out.payment.id}/pdf`, { method: "PUT", headers: { Cookie: c, Origin: "https://kad.test", "Content-Type": "application/pdf", "cf-connecting-ip": h.ip }, body }, liveEnv);
    expect((await put(new TextEncoder().encode("hello"))).status).toBe(415);
    expect((await put(new TextEncoder().encode("%PDF-1.7 x"), cookie)).status).toBe(403);
    expect((await put(new TextEncoder().encode("%PDF-1.7 the card"))).status).toBe(409);
    for (const action of ["sent", "approve"]) {
      expect((await call(h, liveEnv, "POST", `/api/admin/payments/${out.payment.id}/proof`, { action, round: 0 }, sc)).status).toBe(200);
    }
    expect((await put(new TextEncoder().encode("%PDF-1.7 the card"))).status).toBe(200);

    const after = await h.json(await call(h, liveEnv, "GET", `/api/cards/${id}/payments`, undefined, cookie));
    expect(after.payments.find((p: any) => p.id === out.payment.id).delivered).toBe(true);
    const dl = await call(h, liveEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}/pdf`, undefined, cookie);
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-type")).toBe("application/pdf");
    expect(dl.headers.get("content-disposition")).toMatch(/attachment; filename="kad-.+-A6\.pdf"/);
    expect(await dl.text()).toBe("%PDF-1.7 the card");
    // someone else's account cannot download it
    const other = await h.signIn(`o-${uniq()}@example.com`);
    expect((await call(h, liveEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}/pdf`, undefined, other)).status).toBe(404);
  });
});

describe("payments: the local pretend gateway (PAYMENT_MODE=fake)", () => {
  it("serves a test payment page whose choice the return page then reads", async () => {
    const h = harness();
    const { id, cookie } = await draftCard(h);
    const out = await h.json(await call(h, fakeEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "basic" }, cookie));
    expect(out.checkoutUrl).toBe(`https://kad.test/api/payments/fake/${out.payment.id}`);
    const pageRes = await call(h, fakeEnv, "GET", `/api/payments/fake/${out.payment.id}`);
    expect(await pageRes.text()).toContain("RM39.00");
    const fd = new FormData(); fd.set("result", "paid");
    const post = await h.app.request(`https://kad.test/api/payments/fake/${out.payment.id}`, { method: "POST", body: fd, headers: { "cf-connecting-ip": h.ip } }, fakeEnv);
    expect(post.status).toBe(303);
    expect(post.headers.get("location")).toBe(`https://kad.test/app/cards/${id}/bayaran/${out.payment.id}?r=ok`);
    const st = await h.json(await call(h, fakeEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie));
    expect(st.payment.status).toBe("paid");
    expect(await cardRow(id)).toEqual({ tier: "basic", status: "paid" });
  });

  it("is refused on a site that is not local, even with CHIP keys: no pretend page, no online payment at all", async () => {
    const h = harness();
    const { id, cookie } = await draftCard(h);
    const out = await h.json(await call(h, fakeEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "basic" }, cookie));
    for (const deployed of [{ ...env, PAYMENT_MODE: "fake", PUBLIC_ORIGIN: "https://kad.warkah.com.my" }, { ...chipEnv, PAYMENT_MODE: "fake", PUBLIC_ORIGIN: "https://kad.warkah.com.my" }]) {
      expect((await h.json(await call(h, deployed, "GET", `/api/cards/${id}/payments`, undefined, cookie))).online).toBe(false);
      expect((await call(h, deployed, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "basic" }, cookie)).status).toBe(503);
      expect((await call(h, deployed, "GET", `/api/payments/fake/${out.payment.id}`)).status).toBe(404);
      const fd = new FormData(); fd.set("result", "paid");
      expect((await h.app.request(`https://kad.test/api/payments/fake/${out.payment.id}`, { method: "POST", body: fd, headers: { "cf-connecting-ip": h.ip } }, deployed)).status).toBe(404);
    }
    expect((await cardRow(id))?.status).toBe("draft");
  });

  it("is not there without PAYMENT_MODE=fake, and a fake payment is never settled by a real setup", async () => {
    const h = harness();
    const { id, cookie } = await draftCard(h);
    const out = await h.json(await call(h, fakeEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "basic" }, cookie));
    expect((await call(h, chipEnv, "GET", `/api/payments/fake/${out.payment.id}`)).status).toBe(404);
    await env.DB.prepare("UPDATE payments SET fake_result = 'paid' WHERE id = ?").bind(out.payment.id).run();
    const st = await h.json(await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie));
    expect(st.payment.status).toBe("pending");
    expect((await cardRow(id))?.status).toBe("draft");
  });
});

describe("payments: printed cards and the products", () => {
  const delivery = { name: "Aiman", phone: "012-345 6789", address: "No. 1, Jalan Contoh", postcode: "75460", city: "Melaka", state: "Melaka" };

  it("uses every advertised pack price plus one delivery fee", () => {
    expect(PRINT_CARDS).toEqual([[50,68],[100,115],[150,155],[200,185],[250,215],[300,245],[350,265],
      [400,280],[500,300],[600,330],[700,365],[800,410],[1000,495]]);
    for (const [count, price] of PRINT_CARDS) {
      for (const state of MY_STATES) {
        const fee = ["Sabah", "Sarawak", "W.P. Labuan"].includes(state) ? 15 : 10;
        expect(printPriceSen("A6", count, state)).toBe((price + fee) * 100);
      }
    }
    expect(printPriceSen("A5", 50, "Johor")).toBeNull();
    expect(printPriceSen("A6", 50, "")).toBeNull();
    expect(printPriceSen("A6", 125, "Johor")).toBeNull();
  });

  it("a PDF or printed-cards card is created as such, cannot be published, and is not sold a website package", async () => {
    const h = harness();
    chip();
    const cookie = await h.signIn(`prod-${uniq()}@example.com`);
    const made = await h.json(await h.call("POST", "/api/cards", { theme: "lover", product: "print" }, cookie));
    expect(made.card.product).toBe("print");
    expect((await call(h, chipEnv, "POST", `/api/cards/${made.card.id}/checkout`, { kind: "card", tier: "full" }, cookie)).status).toBe(409);
    expect((await h.call("POST", `/api/cards/${made.card.id}/publish`, {}, cookie)).status).toBe(409);
    expect((await h.call("POST", "/api/cards", { theme: "lover", product: "poster" }, cookie)).status).toBe(400);
  });

  it("needs only the names and the event; charges the price list plus posting; staff record it posted", async () => {
    const h = harness();
    const liveEnv = { ...chipEnv, PAYMENT_MODE: "live" };
    const gw = chip(false);
    const cookie = await h.signIn(`pr-${uniq()}@example.com`);
    const made = await h.json(await h.call("POST", "/api/cards", { theme: "lover", product: "print" }, cookie));
    const id = made.card.id;
    expect((await call(h, liveEnv, "POST", `/api/cards/${id}/checkout`, { kind: "print", size: "A6", quantity: 100, delivery }, cookie)).status).toBe(409);
    // the names and the event, no photos
    await h.call("PATCH", `/api/cards/${id}`, { baseVersion: 1, patch: {
      couple: { first: "groom", groom: { name: "Muhammad Aiman", full: "bin Azahari", short: "Aiman" }, bride: { name: "Nurul Alyana", full: "binti Che Aman", short: "Alyana" } },
      date: { start: "2027-08-08T11:00:00+08:00", end: "2027-08-08T15:00:00+08:00" },
      venue: { name: "Seri Mentari Glasshall", address: "Melaka" }
    } }, cookie);
    const card = (await h.json(await h.call("GET", `/api/cards/${id}`, undefined, cookie))).card;
    expect(card.printReady).toBe(true);
    expect((await call(h, liveEnv, "POST", `/api/cards/${id}/checkout`, { kind: "pdf", size: "A6", whatsapp: "0123456789" }, cookie)).status).toBe(409);
    expect(card.ready).toBe(false);                       // a website would still need its photo: printed cards do not
    expect((await call(h, liveEnv, "POST", `/api/cards/${id}/checkout`, { kind: "print", size: "A6", quantity: 120, delivery }, cookie)).status).toBe(400);   // not on the list
    expect((await call(h, liveEnv, "POST", `/api/cards/${id}/checkout`, { kind: "print", size: "A6", quantity: 100, delivery: { ...delivery, postcode: "7546" } }, cookie)).status).toBe(400);
    const out = await h.json(await call(h, liveEnv, "POST", `/api/cards/${id}/checkout`, { kind: "print", size: "A6", quantity: 100, delivery }, cookie));
    expect(gw.made[0].purchase.products[0].price).toBe((115 + 10) * 100);   // 100 x A6 + posting in the Peninsula
    expect((await call(h, liveEnv, "POST", `/api/cards/${id}/checkout`, { kind: "print", size: "A5", quantity: 50, delivery }, cookie)).status).toBe(400);
    const sabah = await h.json(await call(h, liveEnv, "POST", `/api/cards/${id}/checkout`, { kind: "print", size: "A6", quantity: 50, delivery: { ...delivery, state: "Sabah" } }, cookie));
    expect(gw.made[1].purchase.products[0].price).toBe((68 + 15) * 100);
    expect(sabah.payment.id).not.toBe(out.payment.id);

    gw.state.get([...gw.state.keys()][0])!.status = "paid";
    const st = await h.json(await call(h, liveEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie));
    const orderStatus = async () => {
      const list = await h.json(await h.call("GET", "/api/cards", undefined, cookie));
      const detail = await h.json(await h.call("GET", `/api/cards/${id}`, undefined, cookie));
      expect(list.cards.find((c: any) => c.id === id).orderStatus).toBe(detail.card.orderStatus);
      return detail.card.orderStatus;
    };
    expect(await orderStatus()).toBe("in_progress");
    expect(st.payment).toMatchObject({ status: "paid", kind: "print", size: "A6", quantity: 100, delivered: false, delivery: { city: "Melaka" } });

    const staff = `adm-${uniq()}@example.com`;
    const sc = await h.signIn(staff);
    await grantTestAdmin(staff);
    const list = await h.json(await call(h, liveEnv, "GET", "/api/admin/payments?kind=print&open=1", undefined, sc));
    expect(list.payments.map((p: any) => p.id)).toEqual([out.payment.id]);
    expect((await call(h, liveEnv, "POST", `/api/admin/payments/${out.payment.id}/posted`, { tracking: "EP123456789MY" }, cookie)).status).toBe(403);
    const proof = async (action: string, round: number, user = sc) =>
      (await call(h, liveEnv, "POST", `/api/admin/payments/${out.payment.id}/proof`, { action, round }, user)).status;
    expect(list.payments[0].proof).toBeUndefined();
    expect(list.payments[0].delivery).toBeNull();
    const details = `/api/admin/payments/${out.payment.id}/details`;
    expect((await call(h, liveEnv, "POST", details, {}, cookie)).status).toBe(403);
    expect((await h.json(await call(h, liveEnv, "POST", details, {}, sc))).proof).toMatchObject({ whatsapp: delivery.phone, venue: { address: "Melaka" } });
    expect(await proof("sent", 0, cookie)).toBe(403);
    expect(await proof("approve", 0)).toBe(409);
    expect((await call(h, liveEnv, "POST", `/api/admin/payments/${out.payment.id}/posted`, {}, sc)).status).toBe(409);
    for (let round = 0; round < 3; round++) {
      expect(await proof("sent", round)).toBe(200);
      expect(await proof("amend", round)).toBe(200);
      expect(await proof("amend", round)).toBe(409);
    }
    expect(await proof("sent", 3)).toBe(200);
    expect(await proof("amend", 3)).toBe(409);
    expect(await proof("approve", 2)).toBe(409);
    expect(await proof("approve", 3)).toBe(200);
    expect((await call(h, liveEnv, "POST", `/api/admin/payments/${out.payment.id}/posted`, { tracking: "EP123456789MY" }, sc)).status).toBe(200);
    const after = await h.json(await call(h, liveEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie));
    expect(await orderStatus()).toBe("completed");
    expect(after.payment).toMatchObject({ delivered: true, tracking: "EP123456789MY" });
  });
});

describe("payments: the motion video", () => {
  it("is a product of its own: names and the event only, RM29 (from RM49), draft rounds on WhatsApp, then staff upload the MP4", async () => {
    const h = harness();
    const gw = chip();
    const cookie = await h.signIn(`vid-${uniq()}@example.com`);
    const made = await h.json(await h.call("POST", "/api/cards", { theme: "lover", product: "video" }, cookie));
    expect(made.card.product).toBe("video");
    const id = made.card.id;
    // not a website: no package, nothing to publish; not before the names and the event are in
    expect((await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "card", tier: "full" }, cookie)).status).toBe(409);
    expect((await h.call("POST", `/api/cards/${id}/publish`, {}, cookie)).status).toBe(409);
    expect((await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "video", whatsapp: "0123456789" }, cookie)).status).toBe(409);
    await h.call("PATCH", `/api/cards/${id}`, { baseVersion: 1, patch: {
      couple: { first: "groom", groom: { name: "Muhammad Aiman", full: "bin Azahari", short: "Aiman" }, bride: { name: "Nurul Alyana", full: "binti Che Aman", short: "Alyana" } },
      date: { start: "2030-05-30T11:00:00+08:00", end: "2030-05-30T16:00:00+08:00" },
      venue: { name: "Rumah Abang Jamil", address: "Melaka" }
    } }, cookie);
    expect((await h.json(await h.call("GET", `/api/cards/${id}`, undefined, cookie))).card.printReady).toBe(true);
    expect((await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "video" }, cookie)).status).toBe(400);
    expect((await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "video", whatsapp: "0123456789", size: "A6" }, cookie)).status).toBe(400);

    const info = await h.json(await call(h, chipEnv, "GET", `/api/cards/${id}/payments`, undefined, cookie));
    expect(info.prices).toMatchObject({ video: 2900, videoWas: 4900 });
    const out = await h.json(await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "video", whatsapp: "0123456789" }, cookie));
    expect(gw.made[0].purchase.products[0]).toMatchObject({ price: 2900 });
    expect(gw.made[0].purchase.products[0].name).toContain("Video gerak");
    // the same checkout again within half an hour is the same payment
    expect((await h.json(await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "video", whatsapp: "0123456789" }, cookie))).payment.id).toBe(out.payment.id);
    gw.state.get([...gw.state.keys()][0])!.status = "paid";
    const st = await h.json(await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie));
    expect(st.payment).toMatchObject({ status: "paid", kind: "video", size: null, delivered: false, hasVideo: false, proofState: "preparing" });
    expect((await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}/video`, undefined, cookie)).status).toBe(404);
    // paid: the card's page shows the order in progress (like a print order), not a draft still to check and pay for
    const orderStatus = async () => (await h.json(await h.call("GET", `/api/cards/${id}`, undefined, cookie))).card.orderStatus;
    expect(await orderStatus()).toBe("in_progress");
    expect((await h.json(await h.call("GET", "/api/cards", undefined, cookie))).cards.find((c: any) => c.id === id).orderStatus).toBe("in_progress");

    const staff = `adm-${uniq()}@example.com`;
    const sc = await h.signIn(staff);
    await grantTestAdmin(staff);
    const list = await h.json(await call(h, chipEnv, "GET", "/api/admin/payments?kind=video&open=1", undefined, sc));
    expect(list.payments.map((p: any) => p.id)).toEqual([out.payment.id]);
    expect((await h.json(await call(h, chipEnv, "POST", `/api/admin/payments/${out.payment.id}/details`, {}, sc))).proof).toMatchObject({ whatsapp: "0123456789", venue: { name: "Rumah Abang Jamil" } });
    const mp4 = (tail: string) => new Uint8Array([0, 0, 0, 24, ...new TextEncoder().encode("ftypisom"), ...new TextEncoder().encode(tail)]);
    const put = (body: Uint8Array, c = sc) => h.app.request(`https://kad.test/api/admin/payments/${out.payment.id}/video`, { method: "PUT", headers: { Cookie: c, Origin: "https://kad.test", "Content-Type": "video/mp4", "cf-connecting-ip": h.ip }, body }, chipEnv);
    expect((await put(mp4("film"))).status).toBe(409);              // not before the customer approved the draft
    const proof = async (action: string, round: number) => (await call(h, chipEnv, "POST", `/api/admin/payments/${out.payment.id}/proof`, { action, round }, sc)).status;
    for (let round = 0; round < 3; round++) { expect(await proof("sent", round)).toBe(200); expect(await proof("amend", round)).toBe(200); }
    expect(await proof("sent", 3)).toBe(200);
    expect(await proof("amend", 3)).toBe(409);                        // three rounds of amendments, like the PDF
    expect(await proof("approve", 3)).toBe(200);
    // approving does not deliver a video: the upload does
    expect((await h.json(await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie))).payment.delivered).toBe(false);
    expect((await put(new TextEncoder().encode("%PDF-1.7 not a film"))).status).toBe(415);
    expect((await put(mp4("film"), cookie)).status).toBe(403);
    expect((await put(mp4("the film"))).status).toBe(200);
    // the PDF upload does not take a video order
    expect((await h.app.request(`https://kad.test/api/admin/payments/${out.payment.id}/pdf`, { method: "PUT", headers: { Cookie: sc, Origin: "https://kad.test", "cf-connecting-ip": h.ip }, body: new TextEncoder().encode("%PDF-1.7 x") }, chipEnv)).status).toBe(404);

    const after = await h.json(await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie));
    expect(after.payment).toMatchObject({ delivered: true, hasVideo: true, hasPdf: false });
    expect(await orderStatus()).toBe("completed");
    const dl = await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}/video`, undefined, cookie);
    expect(dl.status).toBe(200);
    expect(dl.headers.get("content-type")).toBe("video/mp4");
    expect(dl.headers.get("content-disposition")).toMatch(/attachment; filename="video-.+\.mp4"/);
    expect(new Uint8Array(await dl.arrayBuffer())).toEqual(mp4("the film"));
    expect((await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}/video`, undefined, await h.signIn(`o-${uniq()}@example.com`))).status).toBe(404);
  });

  it("can be deleted by its owner while the order is unfinished; staff still see the order and its details", async () => {
    const h = harness();
    const gw = chip();
    const cookie = await h.signIn(`vdel-${uniq()}@example.com`);
    const id = (await h.json(await h.call("POST", "/api/cards", { theme: "lover", product: "video" }, cookie))).card.id;
    await h.call("PATCH", `/api/cards/${id}`, { baseVersion: 1, patch: {
      couple: { first: "groom", groom: { name: "Muhammad Aiman", full: "bin Azahari", short: "Aiman" }, bride: { name: "Nurul Alyana", full: "binti Che Aman", short: "Alyana" } },
      date: { start: "2030-05-30T11:00:00+08:00", end: "2030-05-30T16:00:00+08:00" }, venue: { name: "Rumah Abang Jamil", address: "Melaka" }
    } }, cookie);
    const out = await h.json(await call(h, chipEnv, "POST", `/api/cards/${id}/checkout`, { kind: "video", whatsapp: "0123456789" }, cookie));
    gw.state.get([...gw.state.keys()][0])!.status = "paid";
    expect((await h.json(await call(h, chipEnv, "GET", `/api/cards/${id}/payments/${out.payment.id}`, undefined, cookie))).payment.status).toBe("paid");
    expect((await h.call("DELETE", `/api/cards/${id}`, undefined, cookie)).status).toBe(200);
    expect((await h.call("GET", `/api/cards/${id}`, undefined, cookie)).status).toBe(404);
    const staff = `adm-${uniq()}@example.com`;
    const sc = await h.signIn(staff);
    await grantTestAdmin(staff);
    const list = await h.json(await call(h, chipEnv, "GET", "/api/admin/payments?kind=video&open=1", undefined, sc));
    expect(list.payments.find((p: any) => p.id === out.payment.id)).toMatchObject({ names: "Aiman & Alyana" });
    expect((await h.json(await call(h, chipEnv, "POST", `/api/admin/payments/${out.payment.id}/details`, {}, sc))).proof).toMatchObject({ whatsapp: "0123456789" });
  });
});
