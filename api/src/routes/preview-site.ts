// A customer's preview card, served at /p/<token>/ from R2. The link is unguessable and works for 7 days after the last build, so the couple
// can show family before paying. It is a page of the customer's own words: never indexed, never sent as a referrer, and sandboxed so a page
// on it cannot reach the app's cookies or API even if someone sent a link to somebody else.
//
// The sandbox (no allow-same-origin) gives the page an opaque origin, "null". A null-origin page fetches everything that needs CORS as a
// cross-origin request: module scripts (the engine's core/card.js and core/motion.js are <script type="module">, and they import more),
// web fonts, fetch() of JSON, crossorigin images and media. Without permission the browser drops them and the envelope never opens.
// So every file of a preview other than its pages says Access-Control-Allow-Origin: * . That gives nothing away: the files are the same
// ones the page itself shows, behind the same unguessable token, and no cookie is ever sent or read with them (a wildcard never carries
// credentials). The pages themselves get no CORS header, and keep the sandbox.
import { Hono } from "hono";
import { serveObject } from "../lib/media";
import { previewPrefix } from "../lib/previews";
import type { AppEnv } from "../lib/session";
import { BOARD_LOOK, BOARD_PAGE } from "../lib/card-app";
import { notFound, pointAstroAssets } from "../lib/card-pages";

const gone = notFound;   // a real 404, with the app's own not-found page (lib/card-pages.ts): the app's single-page fallback must not answer 200 for a card

export const previewSite = new Hono<AppEnv>();

const SANDBOX = "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals; frame-ancestors 'self'";

async function serve(c: import("hono").Context<AppEnv>, token: string, rest: string) {
  if (!/^[a-f0-9]{32}$/.test(token)) return gone(c);
  const row = await c.env.DB.prepare("SELECT preview_job FROM cards WHERE preview_token = ? AND preview_job IS NOT NULL AND preview_expires > ?").bind(token, c.get("now")).first<{ preview_job: string }>();
  if (!row) return gone(c);
  let path = decodeURIComponent(rest);
  if (path === "" || path.endsWith("/")) path += "index.html";
  if (path.split("/").some((s) => s === ".." || s === ".")) return gone(c);
  let res = await serveObject(c.env.MEDIA, previewPrefix(token, row.preview_job) + path, c.req.raw, "private, max-age=30");
  if (!res && !path.includes(".")) {
    res = await serveObject(c.env.MEDIA, previewPrefix(token, row.preview_job) + path + "/index.html", c.req.raw, "private, max-age=30");
    if (res) path += "/index.html";
  }
  if (!res) return gone(c);
  const page = path.endsWith(".html");
  if (page && res.status === 200) {
    res = pointAstroAssets(res, `/p/${token}/`);   // Astro's stylesheets from this preview's folder (previews built before the engine did it)
    // The preview's Papan RSVP in the Warkah Kad look, the same as the live card's (lib/card-app.ts), but without the app
    if (/(^|\/)admin\/index\.html$/.test(path)) {
      res = new HTMLRewriter()
        .on('meta[name="theme-color"]', { element: (el) => { el.setAttribute("content", BOARD_PAGE); } })
        .on("head", { element: (el) => { el.append(BOARD_LOOK, { html: true }); } }).transform(res);
    }
  }
  const out = new Response(res.body, res);
  if (page) { out.headers.delete("Content-Length"); out.headers.delete("ETag"); }
  out.headers.set("X-Robots-Tag", "noindex, nofollow");
  out.headers.set("Referrer-Policy", "no-referrer");
  out.headers.set("Content-Security-Policy", SANDBOX);
  if (!page) out.headers.set("Access-Control-Allow-Origin", "*");   // the sandboxed page's scripts, fonts and data (see the top of this file)
  return out;
}

previewSite.get("/:token", async (c) => (/^[a-f0-9]{32}$/.test(c.req.param("token")) ? c.redirect(`/p/${c.req.param("token")}/`, 301) : gone(c)));
previewSite.get("/:token/*", (c) => serve(c, c.req.param("token"), c.req.path.split("/").slice(3).join("/")));
