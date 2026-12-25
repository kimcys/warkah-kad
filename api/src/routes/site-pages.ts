// The site's own pages, after every API route and the card host have had their turn (app.notFound in index.ts).
//  - The public pages (/, the policies, the guides) are answered with the copy the build saved with headless Chromium (scripts/prerender.mjs in
//    the repo root, into dist/_pre/), so search engines and link previews read the whole page; the app then starts over it as usual.
//  - Everything else is the app's shell, kept out of search results: the account and builder (/app), and any other address.
//    An address the app has no page for (src/main.js draws "Halaman tidak dijumpai" there: /harga, /x, /panduan/tiada-panduan) is the same
//    shell with HTTP 404, so search engines and link checkers see it is not a page. appPage() below is the list of what the app does draw.
//  - /_pre/ itself is never served under its own name (one address per page).
import type { Context } from "hono";
import type { AppEnv } from "../lib/session";

export const PRERENDERED: Record<string, string> = {
  "/": "/_pre/home",
  "/terma": "/_pre/terma",
  "/privasi": "/_pre/privasi",
  "/terma/bayaran-balik": "/_pre/terma/bayaran-balik",
  // Panduan & alat (src/lib/guides-content.js)
  "/panduan": "/_pre/panduan",
  "/panduan/perancang-tarikh-jemputan": "/_pre/panduan/perancang-tarikh-jemputan",
  "/panduan/mesej-jemputan-whatsapp": "/_pre/panduan/mesej-jemputan-whatsapp",
  "/panduan/bila-hantar-kad-kahwin": "/_pre/panduan/bila-hantar-kad-kahwin",
  "/panduan/contoh-ayat-kad-kahwin": "/_pre/panduan/contoh-ayat-kad-kahwin",
  "/panduan/kongsi-kad-digital-whatsapp": "/_pre/panduan/kongsi-kad-digital-whatsapp"
};

// The guides the app has (the saved pages above are the full list: a new guide is added there too, see src/lib/guides-content.js).
const GUIDES = new Set(Object.keys(PRERENDERED).filter((p) => p.startsWith("/panduan/")).map((p) => p.slice("/panduan/".length)));

/** Whether the app draws a page at this address (src/main.js render()), rather than its not-found screen. */
export function appPage(pathname: string): boolean {
  const [first = "", second] = pathname.split("/").filter(Boolean);
  if (first === "" || first === "index.html") return true;
  if (first === "app" || first === "privasi" || first === "terma") return true;   // the account and builder; the policies (any sub-path shows the policy)
  if (first === "panduan") return !second || GUIDES.has(second);
  return false;
}

export async function sitePage(c: Context<AppEnv>): Promise<Response> {
  const url = new URL(c.req.url);
  if (url.pathname.startsWith("/api/")) return c.json({ error: "not_found" }, 404);
  if (url.pathname === "/_pre" || url.pathname.startsWith("/_pre/")) return c.text("Tidak dijumpai", 404);
  const saved = PRERENDERED[url.pathname.replace(/\/+$/, "") || "/"];
  if (saved && (c.req.method === "GET" || c.req.method === "HEAD")) {
    const res = await c.env.ASSETS.fetch(new Request(new URL(saved + url.search, url), { method: c.req.method, headers: c.req.raw.headers }));
    if (res.ok) {
      const out = new Response(res.body, res);
      out.headers.delete("X-Robots-Tag");
      out.headers.set("Cache-Control", "public, max-age=0, must-revalidate");
      return out;
    }
  }
  const res = await c.env.ASSETS.fetch(c.req.raw);
  if (!(res.headers.get("Content-Type") || "").startsWith("text/html")) return res;
  const missing = res.ok && !appPage(url.pathname);
  const out = new Response(res.body, missing ? { status: 404, headers: res.headers } : res);
  out.headers.set("X-Robots-Tag", "noindex");
  if (missing) { out.headers.set("Cache-Control", "no-store"); out.headers.delete("ETag"); }
  return out;
}
