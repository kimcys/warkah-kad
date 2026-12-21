// The staff app: /app/admin installs on a phone's home screen as "Warkah Admin" (the seal on dark, so it is not mistaken for a couple's app).
// public/brand/pwa/admin.webmanifest names it and limits it to /app/admin; /admin-sw.js only shows a "no connection" page and keeps
// nothing: every admin page is loaded fresh, so a lost phone shows nothing without signing in (email code + authenticator).
// The couples' apps are separate: each live card's Papan RSVP (api/src/lib/card-app.ts, public/brand/pwa/board.js).
import { h } from "./dom.js";
import { t } from "./i18n.js";

let deferred = null;
const listeners = new Set();
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; listeners.forEach((f) => f()); });
addEventListener("appinstalled", () => { deferred = null; listeners.forEach((f) => f()); });

export const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

function headLink(rel, href, extra = {}) {
  let el = document.head.querySelector(`link[rel="${rel}"][data-app]`);
  if (!href) { el?.remove(); return; }
  if (!el) { el = Object.assign(document.createElement("link"), { rel }); el.dataset.app = ""; document.head.append(el); }
  el.href = href;
  for (const [k, v] of Object.entries(extra)) el.setAttribute(k, v);
}

/** Turns the staff app on while an admin is on /app/admin, and off on every other page. */
export function adminApp(on) {
  headLink("manifest", on ? "/brand/pwa/admin.webmanifest" : "");
  const touch = document.head.querySelector('link[rel="apple-touch-icon"]:not([data-app])');
  if (touch) touch.href = on ? "/brand/pwa/admin-180.png" : "/apple-touch-icon-180.png?v=seal-w";
  if (on && "serviceWorker" in navigator) navigator.serviceWorker.register("/admin-sw.js", { scope: "/app/admin" }).catch(() => {});
}

/** "Pasang aplikasi admin": the browser's install prompt where there is one, the Add to Home Screen steps on iPhone, nothing once installed. */
export function installAdminButton() {
  const box = h("span", { class: "pwa-install" });
  const steps = () => alertSteps();
  const paint = () => {
    if (standalone()) return box.replaceChildren();
    if (deferred) box.replaceChildren(h("button", { type: "button", class: "btn light slim", onclick: async () => { const e = deferred; deferred = null; e.prompt(); await e.userChoice.catch(() => {}); paint(); } }, t("Pasang aplikasi admin")));
    else if (ios()) box.replaceChildren(h("button", { type: "button", class: "btn light slim", onclick: steps }, t("Pasang aplikasi admin")));
    else box.replaceChildren();
  };
  listeners.add(paint);
  paint();
  return box;
}

function alertSteps() {
  const dlg = h("dialog", { class: "pwa-steps" },
    h("h2", {}, t("Pasang di iPhone")),
    h("ol", {},
      h("li", {}, t("Buka halaman ini dalam Safari.")),
      h("li", {}, t("Tekan butang Kongsi (petak dengan anak panah ke atas).")),
      h("li", {}, t("Pilih “Tambah ke Skrin Utama”, kemudian tekan “Tambah”."))),
    h("form", { method: "dialog" }, h("button", { class: "btn primary slim" }, t("Faham"))));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
