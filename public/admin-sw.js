// Warkah Admin (the staff app, scope /app/admin; src/lib/pwa.js). Keeps nothing: every page and every answer comes from the network,
// so nothing about customers stays on the phone. With no connection it shows one page that says so.
const OFFLINE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Warkah Admin</title>' +
  '<body style="font:16px system-ui;padding:40px 24px;text-align:center;color:#eee;background:#1C1816"><h1 style="font-size:20px">Tiada sambungan internet</h1>' +
  '<p>Warkah Admin tidak menyimpan apa-apa di telefon. Sambung semula, kemudian buka semula aplikasi.</p></body>';
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.mode !== "navigate") return;
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { "Content-Type": "text/html; charset=utf-8" } })));
});
