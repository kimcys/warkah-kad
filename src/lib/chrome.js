// Warkah Kad's own frame around every non-invitation page: the header (seal + wordmark, discovery, account) and the footer
// (support, privacy, terms). The couple's invitation and its Papan RSVP keep their own theme and never use this.
import { h } from "./dom.js";
import { t, langSwitch } from "./i18n.js";
import { brandLock } from "./brand.js";

export const WHATSAPP = "60172655375";   // the same number the API reports as CONTACT_WHATSAPP; shown here so the page needs no request
export const wa = (text) => `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`;

/** A link that stays in the app (pushState) but is still a real link: new tab, copy address and keyboard all work. */
export function navLink(go, href, label, props = {}) {
  return h("a", { href, ...props, onclick: (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    const url = new URL(href, location.href);
    if (url.origin !== location.origin) return;
    e.preventDefault();
    if (url.pathname === location.pathname && url.hash) { if (location.hash !== url.hash) location.hash = url.hash; else window.dispatchEvent(new HashChangeEvent("hashchange")); return; }
    go(url.pathname + url.search + url.hash);
  } }, label);
}

/**
 * The header. `links` are [href, label, current?] for the middle; `actions` are nodes for the right (Log masuk, Kad saya, Log keluar).
 * BM | EN sits first on the right, before the account buttons, as in Warkah Kenang. On a phone the middle links scroll sideways
 * under the brand.
 */
let watching = false;
/** The header's hairline shows once the page has scrolled (Kenang), so the hero starts on clean white. */
function watchScroll() {
  if (watching || typeof window === "undefined") return;
  watching = true;
  const set = () => document.documentElement.classList.toggle("scrolled", window.scrollY > 8);
  window.addEventListener("scroll", set, { passive: true });
  set();
}

/** home: where the brand goes. Signed in, that is the customer's cards (Kad saya), not the marketing page. */
export function siteHeader({ go, links = [], actions = [], home = "/" }) {
  watchScroll();
  return h("header", { class: "site-bar" },
    h("div", { class: "shell site-bar-in" },
      navLink(go, home, brandLock("maroon", "Warkah Kad"), { class: "brand", "aria-label": home === "/" ? t("Warkah Kad, laman utama") : t("Warkah Kad, kad saya") }),
      links.length ? h("nav", { class: "site-nav", "aria-label": t("Navigasi utama") }, ...links.map(([href, label, on]) => navLink(go, href, label, { "aria-current": on ? "page" : null }))) : null,
      h("div", { class: "site-actions" }, h("span", { class: "site-lang" }, langSwitch()), ...actions)));
}

export function siteFooter({ go }) {
  return h("footer", { class: "site-foot" },
    h("div", { class: "shell site-foot-in" },
      h("div", { class: "site-foot-brand" }, brandLock("maroon", "Warkah Kad"), h("p", {}, t("Kad kahwin digital yang anda bina sendiri. Satu pautan untuk jemputan, RSVP dan ucapan."))),
      h("nav", { class: "site-foot-links", "aria-label": t("Pautan kaki halaman") },
        navLink(go, "/#rekaan", t("Koleksi")),
        navLink(go, "/#peribadi", t("Ciri")),
        navLink(go, "/#pakej", t("Pakej")),
        navLink(go, "/terma", t("Terma")),
        navLink(go, "/privasi", t("Privasi")),
        h("a", { href: wa(t("Salam, saya ada pertanyaan tentang Warkah Kad.")), target: "_blank", rel: "noopener noreferrer" }, t("Hubungi kami di WhatsApp"))),
      h("p", { class: "site-foot-small" }, `© ${new Date().getFullYear()} Warkah`)));
}
