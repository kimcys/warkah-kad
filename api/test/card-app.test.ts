import { grantTestAdmin } from "./helpers";
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { harness } from "./helpers";
import { build, buildEnv, bytes, finishJob, html, readyCard, serveAs, type H } from "./build-helpers";

// The couple's app: every live card's Papan RSVP (/<slug>/admin/) gets a manifest, a service worker and the app script (lib/card-app.ts).
const CARD_HOST = "cards.test";
const hostEnv = { ...buildEnv, CARD_HOST };
const asHost = (h: H, path: string) => h.app.request(`https://${CARD_HOST}${path}`, { headers: { "cf-connecting-ip": h.ip } }, hostEnv);
const board = "<!doctype html><html lang=\"ms\"><head><meta name=\"theme-color\" content=\"#fff0cd\"><title>Papan RSVP</title></head><body><main class=\"admin-shell\"></main></body></html>";

async function liveCard(h: H) {
  await env.DB.prepare("UPDATE card_jobs SET state = 'ready' WHERE state IN ('queued', 'building')").run();
  const staff = `admin-${Math.random().toString(36).slice(2)}@example.com`;
  const a = await h.signIn(staff);
  await grantTestAdmin(staff);
  const card = await readyCard(h);
  await h.call("POST", `/api/cards/${card.id}/preview`, {}, card.cookie);
  await finishJob(h, (await h.json(await build(h, "POST", "/claim"))).job.id);
  await h.call("PATCH", `/api/admin/cards/${card.id}`, { paid: true }, a);
  await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie);
  const { job } = await h.json(await build(h, "POST", "/claim"));
  await finishJob(h, job.id, { "index.html": html, "admin/index.html": bytes(board) });
  return { ...card, slug: job.slug as string };
}

describe("the couple's app (Papan RSVP)", () => {
  it("serves a manifest named after the couple, scoped to this board, with the Warkah seal", async () => {
    const h = harness();
    const { slug } = await liveCard(h);
    const res = await asHost(h, `/${slug}/admin/app.webmanifest`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/manifest+json");
    const m = await res.json() as any;
    expect(m).toMatchObject({ id: `/${slug}/admin/`, scope: `/${slug}/admin/`, start_url: `/${slug}/admin/`, display: "standalone" });
    expect(m.name).toContain("Papan RSVP");
    expect(m.short_name).not.toBe("");
    expect(m.icons.map((i: any) => i.src)).toContain("/brand/pwa/card-512.png");
    expect(m.icons.some((i: any) => i.purpose === "maskable")).toBe(true);
    expect(m).toMatchObject({ theme_color: "#ffffff", background_color: "#ffffff" });   // the Warkah Kad look, not the card's colours
  });

  it("serves the service worker as JavaScript, never cached for long", async () => {
    const h = harness();
    const { slug } = await liveCard(h);
    const res = await asHost(h, `/${slug}/admin/sw.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("javascript");
    expect(res.headers.get("cache-control")).toBe("no-cache");
    expect(await res.text()).toContain("warkah-board-v1");
  });

  it("adds the app to the board's head, and leaves the card itself alone", async () => {
    const h = harness();
    const { slug } = await liveCard(h);
    const page = await (await asHost(h, `/${slug}/admin/`)).text();
    expect(page).toContain('<link rel="manifest" href="app.webmanifest">');
    expect(page).toContain("/brand/pwa/board.js");
    expect(page).toMatch(/<meta name="warkah-event-day" content="(\d{4}-\d{2}-\d{2})?">/);
    expect(page).toContain('class="admin-shell"');
    expect(page).toContain("/brand/pwa/board.css");                       // the board in the Warkah Kad look
    expect(page).toContain('<meta name="theme-color" content="#ffffff">');
    expect(page).not.toContain("#fff0cd");
    expect(await (await asHost(h, `/${slug}/`)).text()).not.toContain("app.webmanifest");
  });

  it("shows a customer's preview board in the Warkah Kad look too, without the app", async () => {
    const h = harness();
    await env.DB.prepare("UPDATE card_jobs SET state = 'ready' WHERE state IN ('queued', 'building')").run();
    const { id, cookie } = await readyCard(h);
    await h.call("POST", `/api/cards/${id}/preview`, {}, cookie);
    const { job } = await h.json(await build(h, "POST", "/claim"));
    await finishJob(h, job.id, { "index.html": html, "admin/index.html": bytes(board) });
    const page = await (await serveAs(h, `/p/${job.token}/admin/`)).text();
    expect(page).toContain("/brand/pwa/board.css");
    expect(page).toContain('<meta name="theme-color" content="#ffffff">');
    expect(page).not.toContain("board.js");
    expect(page).not.toContain("app.webmanifest");
    expect(await (await serveAs(h, `/p/${job.token}/`)).text()).not.toContain("board.css");   // the card itself keeps its design
  });

  it("has no app for a card that is not live", async () => {
    const h = harness();
    expect((await asHost(h, "/kad-nolive/admin/app.webmanifest")).status).toBe(404);
    expect((await asHost(h, "/kad-nolive/admin/sw.js")).status).toBe(404);
  });
});
