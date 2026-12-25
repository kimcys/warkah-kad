// Saves the public pages as finished HTML, so search engines and link previews read the full page without running the app. The same
// file in Warkah Kad and Warkah Kenang (scripts/prerender.mjs: change them together). Runs after `vite build`:
//
//   node scripts/prerender.mjs / /terma /privasi           each path is opened in headless Chromium and saved to dist/_pre/
//
// "/" is saved as dist/_pre/home.html, "/terma/bayaran-balik" as dist/_pre/terma/bayaran-balik.html. The Worker answers those paths
// with the saved page; the app then starts as usual and draws the same page over it. The pages are taken in Bahasa Melayu, signed
// out, with reduced motion (so nothing is caught half-way through an animation), and with no API: a page that needs the server for
// its first draw does not belong here. Needs Chromium for Playwright: `npx playwright install chromium` (CI: `--with-deps`).
// SKIP_PRERENDER=1 skips it, for a quick local build.

import { createServer } from "node:http";
import { readFile, mkdir, writeFile, stat } from "node:fs/promises";
import { extname, join, dirname, resolve } from "node:path";

const DIST = resolve(process.argv.find((a) => a.startsWith("--dist="))?.slice(7) || "dist");
const ROUTES = process.argv.slice(2).filter((a) => a.startsWith("/"));
if (process.env.SKIP_PRERENDER === "1") { console.log("prerender: skipped (SKIP_PRERENDER=1)"); process.exit(0); }
if (!ROUTES.length) { console.error("prerender: name the paths to save, e.g. node scripts/prerender.mjs / /terma"); process.exit(1); }

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".avif": "image/avif", ".gif": "image/gif",
  ".woff2": "font/woff2", ".woff": "font/woff", ".mp4": "video/mp4", ".webm": "video/webm", ".mp3": "audio/mpeg", ".txt": "text/plain", ".xml": "application/xml" };
const shell = await readFile(join(DIST, "index.html"), "utf8");

// dist as the Worker would serve it, minus the Worker: the API is "not signed in / not here" for everything
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path.startsWith("/api/")) { res.writeHead(path.startsWith("/api/auth") ? 401 : 404, { "content-type": "application/json" }); return res.end("{}"); }
  const file = join(DIST, path);
  try {
    if (file.startsWith(DIST) && (await stat(file)).isFile()) { res.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" }); return res.end(await readFile(file)); }
  } catch { /* not a file: the app */ }
  if (extname(path)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[".html"] }); res.end(shell);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const origin = `http://127.0.0.1:${server.address().port}`;

let chromium;
try { ({ chromium } = await import("playwright")); } catch { fail("the playwright package is missing: npm install"); }
let browser;
try { browser = await chromium.launch(); } catch (e) { fail(`Chromium for Playwright is not installed: npx playwright install chromium\n${e.message.split("\n")[0]}`); }
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ms-MY", reducedMotion: "reduce", serviceWorkers: "block" });

let failed = 0;
for (const route of ROUTES) {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto(origin + route, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForFunction(() => document.querySelector('link[rel="canonical"]') && document.querySelector("#app h1, #app h2"), null, { timeout: 15000 });
    await page.waitForTimeout(400);   // a last frame for late text (counters, a font swap)
    const html = await page.evaluate(() => {
      // only what the shell has, plus the page: anything the app put straight on <body> (a dialog, a toast) is drawn again when it starts
      for (const el of [...document.body.children]) if (!el.matches("#app, #toast, .skip, script")) el.remove();
      document.documentElement.classList.remove("scrolled", "menu-lock");
      // a video in the saved page must not start downloading before the app takes over (the film on / is 1 to 4 MB): its poster only
      for (const v of document.querySelectorAll("video")) { v.removeAttribute("src"); v.removeAttribute("autoplay"); v.setAttribute("preload", "none"); }
      return "<!doctype html>\n" + document.documentElement.outerHTML;
    });
    const words = (await page.locator("#app").innerText()).split(/\s+/).filter(Boolean).length;
    const title = await page.title();
    if (words < 60) throw new Error(`only ${words} words on the page`);
    if (errors.length) console.warn(`prerender: ${route}: page errors (kept the page): ${errors.slice(0, 3).join(" | ")}`);
    const out = join(DIST, "_pre", (route === "/" ? "home" : route.replace(/^\/|\/$/g, "")) + ".html");
    await mkdir(dirname(out), { recursive: true });
    await writeFile(out, html);
    console.log(`prerender: ${route} -> ${out.slice(DIST.length + 1)} (${words} words, "${title}")`);
  } catch (e) {
    failed++;
    console.error(`prerender: ${route} FAILED: ${e.message.split("\n")[0]}`);
  } finally { await page.close(); }
}
await browser.close();
server.close();
if (failed) fail(`${failed} page(s) not saved`);

function fail(message) { console.error(`prerender: ${message}`); server.close(); process.exit(1); }
