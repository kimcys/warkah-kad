import { migrateGuestNames } from "./lib/guest-privacy";
import { audit } from "./lib/security";
import { Hono } from "hono";
import { senderFromEnv, type EmailSender } from "./lib/email";
import { buildsPending, wakeBuilder } from "./builder";
import { cleanup } from "./lib/cleanup";
import { sameOriginOnly, type AppEnv } from "./lib/session";
import { adminRoutes } from "./routes/admin";
import { authRoutes } from "./routes/auth";
import { buildRoutes } from "./routes/build";
import { sitePage } from "./routes/site-pages";
import { cardSite } from "./routes/card-site";
import { cardGuestRoutes } from "./routes/card-guests";
import { cardRoutes, catalogueRoute } from "./routes/cards";
import { guestRoutes } from "./routes/guest";
import { previewSite } from "./routes/preview-site";
import { adminRequestRoutes, requestRoutes } from "./routes/requests";
import { adminPaymentRoutes, cardPaymentRoutes, paymentRoutes } from "./routes/payments";
import { backupMedia } from "./lib/backup";
import { WORKER_HEADERS } from "./lib/card-pages";

export interface Deps {
  /** Injected in tests; production resolves it from the environment (fails closed without credentials). */
  email: (env: Cloudflare.Env) => EmailSender;
  now: () => number;
}

export function createApp(overrides: Partial<Deps> = {}) {
  const deps: Deps = { email: senderFromEnv, now: Date.now, ...overrides };
  const app = new Hono<AppEnv>();

  app.use("*", async (c, next) => {
    c.set("now", deps.now());
    await next();
    // HSTS and Permissions-Policy on everything the Worker answers (lib/card-pages.ts WORKER_HEADERS); a file passed through from ASSETS
    // already has them from _headers. A response with locked headers (one fetched as is) is copied first.
    const missing = Object.entries(WORKER_HEADERS).filter(([k]) => !c.res.headers.has(k));
    if (!missing.length) return;
    try { for (const [k, v] of missing) c.res.headers.set(k, v); }
    catch {
      const out = new Response(c.res.body, c.res);
      for (const [k, v] of missing) out.headers.set(k, v);
      c.res = out;
    }
  });
  app.use("*", cardSite);   // a published card, on the card host
  app.use("*", audit);
  app.use("/api/*", sameOriginOnly);
  // API answers carry sessions and private data: shared caches must not keep them unless a route says otherwise.
  app.use("/api/*", async (c, next) => {
    await next();
    c.res.headers.set("X-Content-Type-Options", "nosniff");
    if (!c.res.headers.has("Cache-Control")) c.res.headers.set("Cache-Control", "no-store");
  });

  app.get("/api/health", async (c) => {
    const row = await c.env.DB.prepare("SELECT 1 AS ok").first<{ ok: number }>();
    return c.json({ ok: row?.ok === 1 });
  });

  app.route("/api/auth", authRoutes(deps.email));
  app.route("/api/admin", adminRoutes);
  app.route("/api/admin", adminRequestRoutes);
  app.route("/api/requests", requestRoutes());
  app.route("/api/cards", cardRoutes);
  app.route("/api/cards", cardGuestRoutes);
  app.route("/api/cards", cardPaymentRoutes);
  app.route("/api/payments", paymentRoutes);
  app.route("/api/admin", adminPaymentRoutes);
  app.route("/api/catalogue", catalogueRoute);
  app.route("/api/build", buildRoutes);
  app.route("/api/g", guestRoutes);
  app.route("/p", previewSite);

  // The Worker answers first for almost every path (so /<slug>/ can be a card); what it does not own is the site's own files (landing page and builder).
  // The public pages come from the build's saved copies; the rest is the app's shell (routes/site-pages.ts).
  app.notFound(sitePage);
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: err.message === "email_not_configured" ? err.message : "internal" }, 500);
  });

  return app;
}

const DAILY = "0 20 * * *";
const app = createApp();
export { Builder } from "./builder";

export default {
  fetch: app.fetch,
  async scheduled(controller: ScheduledController, env: Cloudflare.Env, ctx: ExecutionContext) {
    // Every minute: keep the builder awake while there is work (and hourly, the media backup). Daily (20:00 UTC = 04:00 Malaysia): cleanup.
    if (controller.cron === DAILY) {
      let email: EmailSender | null = null;
      try { email = senderFromEnv(env); } catch (e) { console.error("cleanup: no email sender, removal reminders wait", e); }
      ctx.waitUntil(cleanup(env, controller.scheduledTime ?? Date.now(), email));
      if (env.MIGRATE_GUEST_NAMES === "true") ctx.waitUntil(migrateGuestNames(env));
    }
    else {
      ctx.waitUntil((async () => { if (await buildsPending(env.DB)) await wakeBuilder(env); })().catch((e) => console.error("wake builder failed", e)));
      // once an hour, at :15: copy new uploads to the backup bucket
      if (new Date(controller.scheduledTime ?? Date.now()).getUTCMinutes() === 15) ctx.waitUntil(backupMedia(env.MEDIA, env.BACKUP, "kad").catch((e) => console.error("backup failed", e)));
    }
  }
} satisfies ExportedHandler<Cloudflare.Env>;
