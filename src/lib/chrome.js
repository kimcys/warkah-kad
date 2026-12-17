// Warkah Kad's own frame around every non-invitation page: the header (seal + wordmark, discovery, account) and the footer
// (support, privacy, terms). The couple's invitation and its Papan RSVP keep their own theme and never use this.
import { h } from "./dom.js";
import { t, langSwitch } from "./i18n.js";
import { brandLock } from "./brand.js";
import { BUSINESS } from "./business.js";
import { POLICY_ROUTES } from "./legal-content.js";
import instagram from "../assets/social/instagram.svg?raw";
import threads from "../assets/social/threads.svg?raw";
import tiktok from "../assets/social/tiktok.svg?raw";
import whatsappSvg from "../assets/contact/whatsapp.svg?raw";
import emailSvg from "../assets/contact/email.svg?raw";
import locationSvg from "../assets/contact/location.svg?raw";

const SOCIAL = { instagram, threads, tiktok };

export const WHATSAPP = BUSINESS.whatsapp;   // the same number the API reports as CONTACT_WHATSAPP; shown here so the page needs no request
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

/** The footer, as on Warkah Kenang: the brand, Laman, Terma & Polisi and Hubungi kami, then the business line. */
export function siteFooter({ go }) {
  const col = (label, ...links) => h("nav", { "aria-label": label }, h("strong", {}, label), ...links);
  const contactIcon = (svg) => h("span", { class: "foot-ic", "aria-hidden": "true", html: svg });
  return h("footer", { class: "site-foot" },
    h("div", { class: "shell site-foot-in" },
      h("div", { class: "site-foot-brand" },
        h("div", {}, brandLock("maroon", "Warkah Kad"), h("p", { class: "foot-by" }, `by ${BUSINESS.name}`)),
        h("p", {}, t("Kad kahwin digital yang anda bina sendiri. Satu pautan untuk jemputan, RSVP dan ucapan.")),
        h("div", { class: "foot-social" }, ...BUSINESS.social.map(({ id, label, url }) =>
          h("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, h("span", { class: "foot-ic", "aria-hidden": "true", html: SOCIAL[id] }), label)))),
      col(t("Laman"), navLink(go, "/", t("Utama")), navLink(go, "/#pakej", t("Pakej")), navLink(go, "/#koleksi", t("Koleksi")), navLink(go, "/app/cards", t("Log Masuk"))),
      col(t("Terma & Polisi"), navLink(go, POLICY_ROUTES.privacy, t("Notis Privasi")), navLink(go, POLICY_ROUTES.terms, t("Terma & Syarat")), navLink(go, POLICY_ROUTES.refund, t("Polisi Bayaran Balik"))),
      h("div", {}, h("strong", {}, t("Hubungi kami")),
        h("a", { href: `https://wa.me/${BUSINESS.whatsapp}`, target: "_blank", rel: "noopener noreferrer", "aria-label": `WhatsApp: ${BUSINESS.phoneLabel}` }, contactIcon(whatsappSvg), BUSINESS.phoneLabel),
        h("a", { href: `mailto:${BUSINESS.email}`, "aria-label": `${t("E-mel")}: ${BUSINESS.email}` }, contactIcon(emailSvg), BUSINESS.email),
        h("p", { class: "foot-place" }, contactIcon(locationSvg), h("span", {}, BUSINESS.address))),
      h("div", { class: "site-foot-small" },
        h("p", {}, `© ${new Date().getFullYear()} Warkah · ${BUSINESS.name} (${BUSINESS.registration} / ${BUSINESS.registrationAlternate})`))));
}
