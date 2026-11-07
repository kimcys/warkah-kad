import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { harness } from "./helpers";
import { build, buildEnv, html, readyCard, type H } from "./build-helpers";

const A = "a".repeat(16), B = "b".repeat(16);
const CARD_HOST = "cards.test";
const asHost = (h: H, path: string) => h.app.request(`https://${CARD_HOST}${path}`, { headers: { "cf-connecting-ip": h.ip } }, { ...buildEnv, CARD_HOST });
const clearQueue = () => env.DB.prepare("UPDATE card_jobs SET state = 'ready' WHERE state IN ('queued', 'building')").run();
const admin = async (h: H) => {
  const email = `admin-${Math.random().toString(36).slice(2)}@example.com`;
  const cookie = await h.signIn(email);
  await env.DB.prepare("UPDATE users SET role = 'admin' WHERE email = ?").bind(email).run();
  return cookie;
};
/** The build server's calls, with the engine version it builds with. */
const claim = async (h: H, engine: string) => { const res = await build(h, "POST", "/claim", undefined, { "X-Engine": engine }); return res.status === 204 ? null : (await h.json(res)).job; };
const finish = async (h: H, jobId: string, engine: string) => {
  expect((await build(h, "PUT", `/jobs/${jobId}/out/index.html`, html)).status).toBe(200);
  return build(h, "POST", `/jobs/${jobId}/done`, { files: ["index.html"], engine });
};

/** A live card built by engine `engine`. */
async function liveCard(h: H, engine: string) {
  await clearQueue();
  const card = await readyCard(h);
  await env.DB.prepare("UPDATE cards SET status = 'paid' WHERE id = ?").bind(card.id).run();
  await h.call("POST", `/api/cards/${card.id}/preview`, {}, card.cookie);
  await finish(h, (await claim(h, engine)).id, engine);
  await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie);
  await finish(h, (await claim(h, engine)).id, engine);
  const slug = (await env.DB.prepare("SELECT slug FROM cards WHERE id = ?").bind(card.id).first<{ slug: string }>())!.slug;
  return { ...card, slug };
}
/** A change to the card after it went live (the same save the editor does). */
async function edit(h: H, card: { id: string; cookie: string }) {
  const got = await h.json(await h.call("GET", `/api/cards/${card.id}`, undefined, card.cookie));
  const res = await h.call("PATCH", `/api/cards/${card.id}`, { baseVersion: got.card.version, patch: { venue: { name: "Dewan Baharu" } } }, card.cookie);
  expect(res.status).toBe(200);
}
const live = async (h: H, a: string) => h.json(await h.call("GET", "/api/admin/live", undefined, a));
const refresh = async (h: H, a: string) => h.call("POST", "/api/admin/live/refresh", {}, a);
const publishView = async (h: H, c: { id: string; cookie: string }) => h.json(await h.call("GET", `/api/cards/${c.id}/publish`, undefined, c.cookie));

describe("live card updates", () => {
  it("is for admins only, and needs an engine version to compare with", async () => {
    const h = harness();
    const customer = await h.signIn(`c-${Math.random().toString(36).slice(2)}@example.com`);
    expect((await h.call("GET", "/api/admin/live", undefined, customer)).status).toBe(403);
    expect((await h.call("POST", "/api/admin/live/refresh", {}, customer)).status).toBe(403);
    await env.DB.prepare("DELETE FROM settings WHERE key = 'engine'").run();
    const a = await admin(h);
    expect((await live(h, a)).engine).toBeNull();
    const none = await refresh(h, a);
    expect(none.status).toBe(409);
    expect((await h.json(none)).error).toBe("engine_unknown");
  });

  it("counts the live cards built by an older engine, and leaves out the ones edited since publishing", async () => {
    const h = harness();
    await clearQueue();
    const a = await admin(h);
    const before = (await live(h, a)).live;
    const one = await liveCard(h, A), two = await liveCard(h, A);
    await claim(h, B);                                             // the build server now reports a newer engine
    expect(await live(h, a)).toMatchObject({ engine: B, live: before + 2, pending: 0 });
    const state = await live(h, a);
    await edit(h, two);
    const after = await live(h, a);
    expect(after.editedSinceLive).toBe(state.editedSinceLive + 1);
    expect(after.outdated).toBe(state.outdated - 1);                // the edited card is not counted: it gets the new engine when its customer publishes
    void one;
  });

  it("rebuilds an outdated card exactly as it is, invisibly to its customer, and records the new engine", async () => {
    const h = harness();
    await clearQueue();
    const a = await admin(h);
    const card = await liveCard(h, A);
    await claim(h, B);
    const first = await h.json(await refresh(h, a));
    expect(first.queued).toBeGreaterThanOrEqual(1);
    expect((await h.json(await refresh(h, a))).queued).toBe(0);     // already waiting: not queued twice

    const view = await publishView(h, card);                         // the customer sees nothing of it
    expect(view).toMatchObject({ state: "live", changed: false });

    let job = await claim(h, B);
    while (job && !(await env.DB.prepare("SELECT 1 AS x FROM card_jobs WHERE id = ? AND card_id = ?").bind(job.id, card.id).first())) { await finish(h, job.id, B); job = await claim(h, B); }
    expect(job).toBeTruthy();
    expect(job.kind).toBe("publish");
    const oldJob = (await env.DB.prepare("SELECT live_job FROM cards WHERE id = ?").bind(card.id).first<{ live_job: string }>())!.live_job;
    expect((await finish(h, job.id, B)).status).toBe(200);

    const row = await env.DB.prepare("SELECT live_job, live_engine, status FROM cards WHERE id = ?").bind(card.id).first<{ live_job: string; live_engine: string; status: string }>();
    expect(row).toMatchObject({ live_engine: B, status: "live" });
    expect(row!.live_job).toBe(job.id);
    expect(row!.live_job).not.toBe(oldJob);
    expect((await env.MEDIA.list({ prefix: `live/${card.slug}/${oldJob}/` })).objects).toHaveLength(0);   // the old files are gone
    expect((await asHost(h, `/${card.slug}/`)).status).toBe(200);                                         // and the card never went offline
    expect(await publishView(h, card)).toMatchObject({ state: "live", changed: false, error: null });
  });

  it("a rebuild that fails or is overtaken by an edit is not shown to the customer, and changes nothing", async () => {
    const h = harness();
    await clearQueue();
    const a = await admin(h);
    const card = await liveCard(h, A);
    await claim(h, B);
    await refresh(h, a);
    await edit(h, card);                                             // edited after the rebuild was queued
    const results: string[] = [];
    for (let i = 0; i < 20; i++) { if (!(await claim(h, B))) break; }
    const failed = await env.DB.prepare("SELECT error FROM card_jobs WHERE card_id = ? AND refresh = 1").bind(card.id).first<{ error: string }>();
    results.push(failed?.error ?? "none");
    expect(results).toEqual(["changed"]);
    expect(await publishView(h, card)).toMatchObject({ state: "live", error: null });
    expect((await asHost(h, `/${card.slug}/`)).status).toBe(200);
  });

  it("never puts a card back online that was taken down while its rebuild waited", async () => {
    const h = harness();
    await clearQueue();
    const a = await admin(h);
    const card = await liveCard(h, A);
    await claim(h, B);
    await refresh(h, a);
    await h.call("POST", `/api/cards/${card.id}/unpublish`, {}, card.cookie);
    // unpublishing cancels the waiting rebuild too
    const job = await env.DB.prepare("SELECT state, error FROM card_jobs WHERE card_id = ? AND refresh = 1").bind(card.id).first<{ state: string; error: string }>();
    expect(job).toMatchObject({ state: "failed", error: "unpublished" });
    expect((await env.DB.prepare("SELECT status FROM cards WHERE id = ?").bind(card.id).first<{ status: string }>())!.status).toBe("paid");
    expect((await asHost(h, `/${card.slug}/`)).status).not.toBe(200);
  });

  it("a waiting rebuild does not swallow the customer's own publish", async () => {
    const h = harness();
    await clearQueue();
    const a = await admin(h);
    const card = await liveCard(h, A);
    await claim(h, B);
    await refresh(h, a);                                             // a rebuild is queued for the version that is live
    await edit(h, card);
    await h.call("POST", `/api/cards/${card.id}/preview`, {}, card.cookie);
    const mine = await claim(h, B);                                  // (the queue may hold other cards' jobs first)
    void mine;
    const queued = await env.DB.prepare("SELECT COUNT(*) AS n FROM card_jobs WHERE card_id = ? AND kind = 'publish' AND refresh = 0").bind(card.id).first<{ n: number }>();
    expect(queued!.n).toBe(1);                                       // only their original publish so far
    // the preview of the edit, then their publish: it must create its own job even though a rebuild is waiting
    for (let i = 0; i < 30; i++) { const j = await claim(h, B); if (!j) break; if (j.kind === "preview") await finish(h, j.id, B); else await build(h, "POST", `/jobs/${j.id}/fail`, { error: "test" }); }
    const res = await h.call("POST", `/api/cards/${card.id}/publish`, {}, card.cookie);
    expect(res.status).toBe(202);
    const own = await env.DB.prepare("SELECT COUNT(*) AS n FROM card_jobs WHERE card_id = ? AND kind = 'publish' AND refresh = 0 AND state = 'queued'").bind(card.id).first<{ n: number }>();
    expect(own!.n).toBe(1);
  });
});
