// Published cards: https://<card host>/<slug>/ is the customer's card, served from R2 (the build server put it there). Only on the card host (CARD_HOST);
// the builder's own paths (/app, /api, ...) are never taken, because a slug cannot be any of them (RESERVED_SLUGS in the kit).
import type { MiddlewareHandler } from "hono";
import { RESERVED_SLUGS } from "@warkah/card-kit";
import { serveObject } from "../lib/media";
import { livePrefix } from "../lib/previews";
import type { AppEnv } from "../lib/session";
import { BOARD_PAGE, CARD_APP_FILES, CARD_APP_SW, cardAppHead, cardAppManifest, type CardAppRow } from "../lib/card-app";
import { CARD_HEADERS, notFound, pointAstroAssets } from "../lib/card-pages";

const gone = notFound;   // the app's own not-found page, with a real 404 (lib/card-pages.ts)

const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
// The site's own public pages at the top of the host, never a card: the guides (also in RESERVED_SLUGS in the kit, so no card can take them).
const SITE_PAGES = new Set(["panduan"]);

export const cardSite: MiddlewareHandler<AppEnv> = async (c, next) => {
  const host = c.env.CARD_HOST;
  if (!host || (c.req.method !== "GET" && c.req.method !== "HEAD")) return next();
  const url = new URL(c.req.url);
  if (url.hostname !== host) return next();
  const [slug, ...rest] = url.pathname.split("/").filter((_, i) => i > 0);
  if (!slug || !SLUG.test(slug) || RESERVED_SLUGS.includes(slug) || SITE_PAGES.has(slug)) return next();
  const row = await c.env.DB.prepare("SELECT live_job, slug, lang, live_json, draft_json FROM cards WHERE slug = ? AND status = 'live' AND live_job IS NOT NULL").bind(slug).first<{ live_job: string } & CardAppRow>();
  if (!row) return gone(c);   // a card address with no live card (never published, or taken down) is not the builder app
  if (rest.length === 0 && !url.pathname.endsWith("/")) return c.redirect(`/${slug}/${url.search}`, 301);   // the card's own links are relative to /<slug>/
  // "/<slug>/admin/" is the board's admin/index.html (the trailing slash leaves an empty last segment: never "admin//index.html")
  let path = decodeURIComponent(rest.filter(Boolean).join("/"));
  if (url.pathname.endsWith("/") || path === "") path = (path ? path + "/" : "") + "index.html";
  if (path.split("/").some((s) => s === ".." || s === ".")) return gone(c);
  // The couple's app (lib/card-app.ts): the board's manifest and service worker, made here for every live card.
  if (CARD_APP_FILES.has(path)) {
    return path.endsWith(".webmanifest")
      ? new Response(JSON.stringify(cardAppManifest(row)), { headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" } })
      : new Response(CARD_APP_SW, { headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff" } });
  }
  const res = await serveObject(c.env.MEDIA, livePrefix(slug, row.live_job) + path, c.req.raw, path.startsWith("_astro/") ? "public, max-age=31536000, immutable" : "public, max-age=60");
  if (!res) return gone(c);
  for (const [k, v] of Object.entries(CARD_HEADERS)) res.headers.set(k, v);
  if (!path.endsWith(".html") || res.status !== 200) return res;
  // a page: its Astro stylesheets from this card's folder (cards built before the engine did it itself)
  let page = pointAstroAssets(res, `/${slug}/`);
  if (path === "admin/index.html") {
    const head = cardAppHead(row);
    page = new HTMLRewriter()
      .on('meta[name="theme-color"]', { element: (el) => { el.setAttribute("content", BOARD_PAGE); } })
      .on("head", { element: (el) => { el.append(head, { html: true }); } }).transform(page);
    page.headers.set("Cache-Control", "private, no-cache");   // the board page carries no guest data, but it changes with this app
  }
  // rewritten as it streams: the length and the stored file's tag no longer describe what is sent
  page.headers.delete("Content-Length");
  page.headers.delete("ETag");
  return page;
};
