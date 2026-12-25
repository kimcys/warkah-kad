// The couple's own app: a published (paid, website) card's Papan RSVP at /<slug>/admin/ installs on a phone's home screen.
// The Worker adds what makes it installable as it serves the board, so every live card has it without being rebuilt:
//   /<slug>/admin/app.webmanifest   the app's name (the couple's names), the Warkah seal icon, its scope (this board only)
//   /<slug>/admin/sw.js             works offline with the last data it loaded; drops saved guest data when the owner is signed out
//   the board's <head>              the manifest link, the iPhone icon and title, the event day, and /brand/pwa/board.js
// board.js adds the install button (Android) or the Add to Home Screen steps (iPhone), sign-in inside the app, and the app's end:
// 30 days after the event the installed app says it has ended (the lists stay in Kad saya).
import { namesOf } from "./cards";

export const CARD_APP_FILES = new Set(["admin/app.webmanifest", "admin/sw.js"]);

export type CardAppRow = { slug: string; lang: string | null; locale?: string | null; live_json: string | null; draft_json: string };

const json = (s: string | null) => { try { const v = JSON.parse(s ?? ""); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** What the app shows: the couple's names, the card's language and the event day (YYYY-MM-DD), from what is published. */
export function cardAppInfo(row: CardAppRow) {
  const card = row.live_json ? json(row.live_json) : json(row.draft_json);
  const names = namesOf(card) || "Warkah Kad";
  const day = /^\d{4}-\d{2}-\d{2}/.exec(String(card.date?.start ?? ""))?.[0] ?? "";
  const lang=card.lang ?? row.locale ?? row.lang ?? "ms";
  const en = lang === "en";
  return { names, day, en, lang };
}

export function cardAppManifest(row: CardAppRow) {
  const { names, en, lang } = cardAppInfo(row);
  const scope = `/${row.slug}/admin/`;
  const icon = (size: number, purpose = "any", file = `card-${size}.png`) => ({ src: `/brand/pwa/${file}`, sizes: `${size}x${size}`, type: "image/png", purpose });
  return {
    id: scope, start_url: scope, scope, display: "standalone", orientation: "portrait",
    name: `${names} · ${lang==="zh"?"出席回复管理":lang==="ta"?"வருகைப் பதில் நிர்வாகம்":en ? "RSVP board" : "Papan RSVP"}`, short_name: names.length <= 24 ? names : names.slice(0, 23) + "…",
    description: lang==="zh"?"在手机上管理宾客回复、祝福与礼物。":lang==="ta"?"உங்கள் தொலைபேசியில் விருந்தினர்களின் வருகைப் பதில்கள், வாழ்த்துகள் மற்றும் பரிசுகள்.":en ? "Your guests' RSVPs, wishes and gifts, on your phone." : "RSVP, ucapan dan hadiah tetamu anda, di telefon anda.",
    lang, background_color: BOARD_PAGE, theme_color: BOARD_PAGE,
    icons: [icon(192), icon(512), icon(512, "maskable", "card-maskable-512.png")]
  };
}

/** The board is shown in the Warkah Kad look (public/brand/pwa/board.css), whatever the card's design: a white page, so a white phone bar. */
export const BOARD_PAGE = "#ffffff";
export const BOARD_LOOK = `<link rel="stylesheet" href="/brand/pwa/board.css?v=2">`;

/** The tags added to the board's <head>. */
export function cardAppHead(row: CardAppRow) {
  const { names, day } = cardAppInfo(row);
  return [
    `<link rel="manifest" href="app.webmanifest">`,
    `<link rel="apple-touch-icon" href="/brand/pwa/card-180.png">`,
    `<meta name="apple-mobile-web-app-capable" content="yes">`,
    `<meta name="mobile-web-app-capable" content="yes">`,
    `<meta name="apple-mobile-web-app-title" content="${esc(names)}">`,
    `<meta name="warkah-event-day" content="${esc(day)}">`,
    BOARD_LOOK,
    `<script type="module" src="/brand/pwa/board.js?v=2"></script>`
  ].join("");
}

/** The board's service worker. Network first; when there is no connection, what this board loaded last.
 *  Only the board's own lists are kept (/api/cards and /api/cards/<id>/guests), never the spreadsheet downloads,
 *  and they are dropped as soon as the server says the visitor is not signed in or not the owner. */
export const CARD_APP_SW = `// Warkah Kad · Papan RSVP app
const CACHE = "warkah-board-v1";
const KEEP_API = (p) => p === "/api/cards" || /^\\/api\\/cards\\/[^/]+\\/guests$/.test(p);
const OFFLINE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Warkah</title>' +
  '<body style="font:16px system-ui;padding:40px 24px;text-align:center;color:#141414;background:#ffffff"><p style="font-size:40px;margin:0">⌁</p>' +
  '<h1 style="font-size:20px">Tiada sambungan internet</h1><p>Sambung semula ke internet, kemudian buka aplikasi ini sekali lagi.</p>' +
  '<p style="color:#7a6a64">No internet connection. Reconnect, then open the app again.</p></body>';
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return;
  const api = u.pathname.startsWith("/api/");
  if (api && !KEEP_API(u.pathname)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(r);
      if (api && (res.status === 401 || res.status === 403)) {
        for (const k of await cache.keys()) if (new URL(k.url).pathname.startsWith("/api/")) await cache.delete(k);
      } else if (res.ok && res.type === "basic") await cache.put(r, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(r, { ignoreSearch: !api });
      if (hit) return hit;
      if (r.mode === "navigate") return new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } });
      throw err;
    }
  })());
});
`;
