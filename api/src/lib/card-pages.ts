// What every built card page gets from the Worker as it is served from R2, live (/<slug>/, routes/card-site.ts) or as a preview
// (/p/<token>/, routes/preview-site.ts):
//  - pointAstroAssets   Astro links two small stylesheets of its own from the site root (/_astro/index.*.css, /_astro/event-schema.*.css),
//                       because the engine builds every card with one config and no `base`. The files are in the card's own _astro/
//                       folder, and the root of this host is the app (its page, not a stylesheet). The engine now points them into the
//                       card's folder at build time (warkah-engine scripts/lib.mjs pointAstroAssets); cards built before that are put
//                       right here, as they are served, so nothing needs rebuilding.
//  - notFound           an address with no card (never published, taken down, a preview that expired, a file that is not there) answers
//                       with the app's own page and a real 404: the app draws its branded "Halaman tidak dijumpai" for any address it
//                       does not know (src/main.js), and search engines and link previews see a 404, never an empty 200.
//  - CARD_HEADERS       the security headers the site's own files get from dist/_headers, which R2 responses do not: a published card
//                       shares the app's origin, and its board (/<slug>/admin/) is signed in, so neither may be framed by another site.
import type { Context } from "hono";
import type { AppEnv } from "./session";

/** `"/_astro/…"` in a served page's links and scripts, pointed at `<prefix>_astro/…` (prefix like "/aiman-alyana/" or "/p/<token>/"). */
export function pointAstroAssets(res: Response, prefix: string): Response {
  const into = (attr: string) => ({ element(el: Element) { const v = el.getAttribute(attr); if (v?.startsWith("/_astro/")) el.setAttribute(attr, prefix + v.slice(1)); } });
  return new HTMLRewriter()
    .on('link[href^="/_astro/"]', into("href"))
    .on('script[src^="/_astro/"]', into("src"))
    .on('img[src^="/_astro/"]', into("src"))
    .transform(res);
}

/** The app's page with HTTP 404 (and noindex), so the app shows its not-found screen. A plain text 404 if the site's files cannot be read. */
export async function notFound(c: Context<AppEnv>): Promise<Response> {
  const headers = { "X-Robots-Tag": "noindex", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  try {
    const shell = await c.env.ASSETS.fetch(new Request(new URL("/", c.req.url), { method: "GET" }));
    if (shell.ok && (shell.headers.get("Content-Type") || "").startsWith("text/html")) {
      const out = new Response(c.req.method === "HEAD" ? null : shell.body, { status: 404, headers: { "Content-Type": shell.headers.get("Content-Type")!, ...headers } });
      for (const [k, v] of Object.entries(CARD_HEADERS)) out.headers.set(k, v);
      return out;
    }
  } catch (e) { console.error("not-found page unavailable", e); }
  // The app's files could not be read (or there are none, as in the API's own tests): a plain page of our own, still HTML and still a 404
  const page = '<!doctype html><html lang="ms"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tidak dijumpai · Warkah Kad</title>'
    + '<body style="font-family:system-ui,sans-serif;max-width:32rem;margin:20vh auto;padding:0 1.5rem;color:#141414"><h1 style="font-size:1.6rem">Halaman tidak dijumpai</h1>'
    + '<p>Pautan ini tiada atau sudah tamat. / This link does not exist or has expired.</p><p><a href="/" style="color:#141414">Warkah Kad</a></p></body></html>';
  const out = new Response(c.req.method === "HEAD" ? null : page, { status: 404, headers: { "Content-Type": "text/html; charset=utf-8", ...headers } });
  for (const [k, v] of Object.entries(CARD_HEADERS)) out.headers.set(k, v);
  return out;
}

/**
 * A published card's pages. frame-ancestors 'self' (and X-Frame-Options for older browsers): the board at /<slug>/admin/ is signed in and
 * could be clickjacked inside another site's frame; the builder's own preview frames are on this origin. base-uri and object-src close
 * <base> and plugin injection. No script-src: a card runs its own inline scripts (its data, the palette), loads Firebase from gstatic
 * for older cards, Google Fonts and the map and music hosts, so a script policy would need its own testing against every theme first.
 */
export const CARD_HEADERS: Record<string, string> = {
  "Content-Security-Policy": "frame-ancestors 'self'; base-uri 'self'; object-src 'none'",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Content-Type-Options": "nosniff"
};

/**
 * What every answer of the Worker carries, as the site's own files do from dist/_headers: HTTPS only for a year, and no camera, microphone
 * or location. Added in index.ts to the API, to published cards and previews (/<slug>/, /p/<token>/) and to the not-found page, when a
 * response has not set them itself. A card asks for none of the three (no frames or location; its map buttons are links to Google Maps or
 * Waze, its music a plain <audio> element), so nothing on a card changes.
 */
export const WORKER_HEADERS: Record<string, string> = {
  "Strict-Transport-Security": "max-age=31536000",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
};
