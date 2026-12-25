import { grantTestAdmin } from "./helpers";
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { harness } from "./helpers";
import { build, buildEnv, bytes, finishJob, html, readyCard, rootLinkedPage, serveAs, state, webp, type H } from "./build-helpers";

const CARD_HOST = "cards.test";
const hostEnv = { ...buildEnv, CARD_HOST };
const asHost = (h: H, path: string, method = "GET") => h.app.request(`https://${CARD_HOST}${path}`, { method, headers: { "cf-connecting-ip": h.ip } }, hostEnv);
const clearQueue = () => env.DB.prepare("UPDATE card_jobs SET state = 'ready' WHERE state IN ('queued', 'building')").run();
const admin = async (h: H) => {
  const email = `admin-${Math.random().toString(36).slice(2)}@example.com`;
  const cookie = await h.signIn(email);
  await grantTestAdmin(email);
  return cookie;
};
const grant = (h: H, adminCookie: string, id: string, body: object) => h.call("PATCH", `/api/admin/cards/${id}`, body, adminCookie);
const publishState = async (h: H, id: string, cookie: string) => h.json(await h.call("GET", `/api/cards/${id}/publish`, undefined, cookie));

/** A card that is complete, paid for (by an admin), and previewed at its current version. */
async function previewedCard(h: H) {
  const card = await readyCard(h);
  await h.call("POST", `/api/cards/${card.id}/preview`, {}, card.cookie);
  const { job } = await h.json(await build(h, "POST", "/claim"));
  await finishJob(h, job.id);
  return card;
}

describe("publish: the gates", () => {
  it("needs sign-in and a card of your own", async () => {
    const h = harness();
    expect((await h.call("POST", "/api/cards/x/publish", {})).status).toBe(401);
    const a = await readyCard(h);
    const other = await h.signIn(`o-${Math.random().toString(36).slice(2)}@example.com`);
    expect((await h.call("POST", `/api/cards/${a.id}/publish`, {}, other)).status).toBe(404);
    expect((await h.call("GET", `/api/cards/${a.id}/publish`, undefined, other)).status).toBe(404);
  });

  it("is refused until the card is paid for (an admin marks it paid until online payment exists)", async () => {
    const h = harness();
    await clearQueue();
    const card = await previewedCard(h);
    const res = await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie);
    expect(res.status).toBe(402);
    expect((await h.json(res)).error).toBe("payment_required");
    // only an admin can say so; a customer cannot give themselves the package
    expect((await grant(h, card.cookie, card.id, { paid: true })).status).toBe(403);
    const a = await admin(h);
    expect((await grant(h, a, card.id, {})).status).toBe(400);
    const granted = await h.json(await grant(h, a, card.id, { paid: true, tier: "full" }));
    expect(granted.card).toMatchObject({ status: "paid", tier: "full" });
  });

  it("is refused without a complete card, and without a preview of the card as it is now", async () => {
    const h = harness();
    await clearQueue();
    const a = await admin(h);
    const card = await readyCard(h);
    await grant(h, a, card.id, { paid: true });
    const noPreview = await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie);
    expect(noPreview.status).toBe(409);
    expect((await h.json(noPreview)).error).toBe("preview_required");

    await h.call("POST", `/api/cards/${card.id}/preview`, {}, card.cookie);
    const { job } = await h.json(await build(h, "POST", "/claim"));
    await finishJob(h, job.id);
    expect((await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie)).status).toBe(202);   // previewed: allowed

    // an edit after the preview: not allowed until they preview again
    await clearQueue();
    const v = (await h.json(await h.call("GET", `/api/cards/${card.id}`, undefined, card.cookie))).card.version;
    await h.call("PATCH", `/api/cards/${card.id}`, { baseVersion: v, patch: { couple: { hashtag: "#baru" } } }, card.cookie);
    expect((await h.json(await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie))).error).toBe("preview_required");

    // an emptied required field: not ready
    await h.call("PATCH", `/api/cards/${card.id}`, { baseVersion: v + 1, patch: { venue: { name: null } } }, card.cookie);
    expect((await h.json(await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie))).error).toBe("not_ready");
  });
});

describe("publish: the build and what is served", () => {
  it("builds from the previewed version, goes live at /<slug>/ on the card host only, and leaves the preview alone", async () => {
    const h = harness();
    await clearQueue();
    const a = await admin(h);
    const card = await previewedCard(h);
    await grant(h, a, card.id, { paid: true });
    const asked = await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie);
    expect(asked.status).toBe(202);
    expect(await h.json(asked)).toMatchObject({ state: "queued", url: null });
    const second = await h.json(await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie));
    expect(second.state).toBe("queued");
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM card_jobs WHERE card_id = ? AND kind = 'publish'").bind(card.id).first<{ n: number }>())?.n).toBe(1);

    const claimed = await h.json(await build(h, "POST", "/claim"));
    expect(claimed.job).toMatchObject({ kind: "publish", tier: "basic" });
    expect(claimed.job.slug).toMatch(/^kad-/);
    expect((await publishState(h, card.id, card.cookie)).state).toBe("building");
    const slug = claimed.job.slug;
    expect((await asHost(h, `/${slug}/`)).status).toBeLessThan(500);
    const done = await finishJob(h, claimed.job.id, { "index.html": rootLinkedPage(`/${slug}/`), "admin/index.html": rootLinkedPage(`/${slug}/`), "_astro/a.js": bytes("console.log(1)"), "event/gallery/1.webp": bytes("x") });
    expect(done.status).toBe(200);

    const live = await publishState(h, card.id, card.cookie);
    expect(live).toMatchObject({ state: "live", changed: false });
    expect(live.url).toBe(`https://${env.CARD_HOST}/${slug}/`);       // the card domain from the Worker's settings
    expect(await env.DB.prepare("SELECT status, live_version, published_at FROM cards WHERE id = ?").bind(card.id).first()).toMatchObject({ status: "live", live_version: claimed.job.draftVersion });

    const page = await asHost(h, `/${slug}/`);
    expect(page.status).toBe(200);
    expect(await page.text()).toContain("hello");
    expect(page.headers.get("x-robots-tag")).toBeNull();                              // (the card itself says noindex in its HTML: the engine does that for every card under a path)
    // the card shares the app's origin: its pages (and its signed-in board) may be framed only by this site
    expect(page.headers.get("content-security-policy")).toBe("frame-ancestors 'self'; base-uri 'self'; object-src 'none'");
    expect(page.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    // a card built before the engine pointed Astro's stylesheets into the card's folder: put right as it is served, on the card and the board
    expect(await (await asHost(h, `/${slug}/`)).text()).toContain(`href="/${slug}/_astro/index.Ab1.css"`);
    const board = await asHost(h, `/${slug}/admin/`);
    expect(board.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(board.headers.get("content-security-policy")).toContain("frame-ancestors 'self'");
    const boardText = await board.text();
    expect(boardText).toContain(`src="/${slug}/_astro/page.Ef3.js"`);
    expect(boardText).toContain("app.webmanifest");                                  // and the couple's app is still added to the board's head
    expect(boardText).not.toContain('"/_astro/');
    expect(page.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect((await asHost(h, `/${slug}/_astro/a.js`)).headers.get("cache-control")).toContain("immutable");
    expect((await asHost(h, `/${slug}`)).status).toBe(301);
    expect((await asHost(h, `/${slug}/nope.html`)).status).toBe(404);
    expect((await asHost(h, `/${slug}/a%2F..%2Fb`)).status).toBe(404);
    // not on any other host, and never for something that is not live
    expect((await serveAs(h, `/${slug}/`)).headers.get("content-type") ?? "").not.toContain("hello");
    expect(await (await h.app.request(`https://kad.test/${slug}/`, {}, hostEnv)).text()).not.toContain("hello");
    const none = await asHost(h, `/kad-zzzzzz/`);
    expect(none.status).toBe(404);                                                   // no such card: the app's own not-found page, a real 404
    expect(none.headers.get("x-robots-tag")).toBe("noindex");
    expect(await none.text()).not.toContain("hello");
    // the preview is still there
    expect((await state(h, card.id, card.cookie)).state).toBe("ready");
    // the card host's own paths are never taken by a card
    expect((await asHost(h, "/api/health")).status).toBe(200);
  });

  it("is not built if the card was edited after they asked: they preview again", async () => {
    const h = harness();
    await clearQueue();
    const a = await admin(h);
    const card = await previewedCard(h);
    await grant(h, a, card.id, { paid: true });
    await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie);
    const v = (await h.json(await h.call("GET", `/api/cards/${card.id}`, undefined, card.cookie))).card.version;
    await h.call("PATCH", `/api/cards/${card.id}`, { baseVersion: v, patch: { couple: { hashtag: "#lain" } } }, card.cookie);
    expect((await build(h, "POST", "/claim")).status).toBe(204);
    expect(await publishState(h, card.id, card.cookie)).toMatchObject({ state: "failed", error: "changed" });
  });

  it("a failed build changes nothing that is live", async () => {
    const h = harness();
    await clearQueue();
    const a = await admin(h);
    const card = await previewedCard(h);
    await grant(h, a, card.id, { paid: true });
    await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie);
    const { job } = await h.json(await build(h, "POST", "/claim"));
    await build(h, "PUT", `/jobs/${job.id}/out/index.html`, html);
    expect((await build(h, "POST", `/jobs/${job.id}/fail`, { error: "missing files: gallery/1.webp" })).status).toBe(200);
    expect(await publishState(h, card.id, card.cookie)).toMatchObject({ state: "failed", error: "build_failed", url: null });
    expect(await env.MEDIA.head(`live/${job.slug}/${job.id}/index.html`)).toBeNull();
    expect((await env.DB.prepare("SELECT status FROM cards WHERE id = ?").bind(card.id).first<{ status: string }>())?.status).toBe("paid");
  });

  it("keeps the current card at the same address while a republish builds, fails, and is retried", async () => {
    const h = harness();
    await clearQueue();
    const a = await admin(h);
    const card = await previewedCard(h);
    await grant(h, a, card.id, { paid: true });
    await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie);
    const first = (await h.json(await build(h, "POST", "/claim"))).job;
    await finishJob(h, first.id, { "index.html": bytes("<p>one"), "old.txt": bytes("old") });

    const v = (await h.json(await h.call("GET", `/api/cards/${card.id}`, undefined, card.cookie))).card.version;
    expect((await h.call("PATCH", `/api/cards/${card.id}`, { baseVersion: v, patch: { couple: { hashtag: "#dua" } } }, card.cookie)).status).toBe(200);
    expect(await publishState(h, card.id, card.cookie)).toMatchObject({ state: "live", changed: true });
    expect(await (await asHost(h, `/${first.slug}/`)).text()).toContain("one");                         // still the old one until they publish again
    expect((await h.json(await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie))).error).toBe("preview_required");

    await h.call("POST", `/api/cards/${card.id}/preview`, {}, card.cookie);
    const pv = (await h.json(await build(h, "POST", "/claim"))).job;
    await finishJob(h, pv.id);
    expect((await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie)).status).toBe(202);
    const second = (await h.json(await build(h, "POST", "/claim"))).job;
    expect(second).toMatchObject({ slug: first.slug, cardDomain: env.CARD_HOST });
    expect((await build(h, "PUT", `/jobs/${second.id}/out/index.html`, bytes("<p>incomplete"))).status).toBe(200);
    const incomplete = await build(h, "POST", `/jobs/${second.id}/done`, { files: ["index.html", "event/cover.jpg"] });
    expect(incomplete.status).toBe(409);
    const beforeFailure = await asHost(h, `/${first.slug}/`);
    expect(beforeFailure.status).toBe(200);
    expect(await beforeFailure.text()).toContain("one");
    expect((await build(h, "POST", `/jobs/${second.id}/fail`, { error: "build failed" })).status).toBe(200);
    const afterFailure = await asHost(h, `/${first.slug}/`);
    expect(afterFailure.status).toBe(200);
    expect(await afterFailure.text()).toContain("one");

    expect((await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie)).status).toBe(202);
    const retry = (await h.json(await build(h, "POST", "/claim"))).job;
    await finishJob(h, retry.id, { "index.html": bytes("<p>two") });
    expect(await publishState(h, card.id, card.cookie)).toMatchObject({ state: "live", changed: false });
    expect(await (await asHost(h, `/${first.slug}/`)).text()).toContain("two");
    expect(await env.MEDIA.head(`live/${first.slug}/${first.id}/old.txt`)).toBeNull();
  });

  it("keeps gifts available until the version that turns them off goes live", async () => {
    const h = harness();
    await clearQueue();
    const a = await admin(h);
    const card = await readyCard(h);
    const path = `/api/cards/${card.id}`;
    const version = async () => (await h.json(await h.call("GET", path, undefined, card.cookie))).card.version;
    const edit = async (patch: object) => {
      expect((await h.call("PATCH", path, { baseVersion: await version(), patch }, card.cookie)).status).toBe(200);
    };
    const claim = async (kind: "preview" | "publish") => {
      const response = await h.call("POST", `${path}/${kind}`, {}, card.cookie);
      expect(response.status, await response.text()).toBe(202);
      const { job } = await h.json(await build(h, "POST", "/claim"));
      expect(job.kind).toBe(kind);
      return job;
    };
    expect((await grant(h, a, card.id, { tier: "full", paid: true })).status).toBe(200);
    const upload = await h.upload(`${path}/assets`, { kind: "gift", slot: "g1" }, webp(400, 400), card.cookie);
    expect(upload.ok).toBe(true);
    await edit({ features: { gifts: true }, gifts: { items: [{ id: "g1", name: "Pinggan", price: "50.00", note: "", url: "https://shopee.com.my/product/1/2" }] } });
    expect((await finishJob(h, (await claim("preview")).id)).status).toBe(200);
    const first = await claim("publish");
    expect((await finishJob(h, first.id)).status).toBe(200);
    const giftPath = `/api/g/${first.slug}/gifts`;
    expect((await h.call("GET", giftPath)).status).toBe(200);
    expect((await h.call("POST", giftPath, { name: "Aisyah", giftId: "g1" })).status).toBe(201);

    await edit({ features: { gifts: false } });
    expect((await h.call("GET", giftPath)).status).toBe(200);
    expect((await finishJob(h, (await claim("preview")).id)).status).toBe(200);
    const stale = await claim("publish");
    await edit({ couple: { hashtag: "#versibaru" } });
    expect((await finishJob(h, stale.id)).status).toBe(409);
    expect((await h.call("GET", giftPath)).status).toBe(200);

    expect((await finishJob(h, (await claim("preview")).id)).status).toBe(200);
    expect((await finishJob(h, (await claim("publish")).id)).status).toBe(200);
    expect((await h.call("GET", giftPath)).status).toBe(404);
    expect((await h.call("POST", giftPath, { name: "Ali", giftId: "g1" })).status).toBe(404);
    expect((await h.call("GET", `/api/g/${first.slug}/rsvp-stats`)).status).toBe(200);
  });

  it("the build server cannot publish a card that was never paid for", async () => {
    const h = harness();
    await clearQueue();
    const card = await previewedCard(h);
    await env.DB.prepare("INSERT INTO card_jobs (id, card_id, kind, draft_version, created_at) SELECT ?, id, 'publish', draft_version, ? FROM cards WHERE id = ?").bind(crypto.randomUUID(), h.clock.now, card.id).run();
    expect((await build(h, "POST", "/claim")).status).toBe(204);
    expect((await env.DB.prepare("SELECT error FROM card_jobs WHERE card_id = ? AND kind = 'publish'").bind(card.id).first<{ error: string }>())?.error).toBe("not_paid");
  });
});
