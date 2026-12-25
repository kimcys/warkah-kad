// Warkah Kad's own frame around every non-invitation page: the header (seal + wordmark, discovery, account) and the footer
// (support, privacy, terms). The couple's invitation and its Papan RSVP keep their own theme and never use this.
import { h, icon } from "./dom.js";
import { t, langSwitch, getLang } from "./i18n.js";
import { brandLock } from "./brand.js";
import { BUSINESS } from "./business.js";
import { POLICY_ROUTES } from "./legal-content.js";
import instagram from "../assets/social/instagram.svg?raw";
import threads from "../assets/social/threads.svg?raw";
import tiktok from "../assets/social/tiktok.svg?raw";
import emailSvg from "../assets/contact/email.svg?raw";
import locationSvg from "../assets/contact/location.svg?raw";

const SOCIAL = { instagram, threads, tiktok };

// No WhatsApp or phone contact on the site for now (owner, 22 Dec 2026): every "contact us" opens an e-mail to Warkah with the message written.
export const mailTo = (text) => `mailto:${BUSINESS.email}?subject=${encodeURIComponent("Warkah Kad")}&body=${encodeURIComponent(text)}`;

/**
 * A gold pen underline under a headline, as on Warkah Kenang: drawn on like ink the first time it scrolls into view; simply there
 * with reduced motion. The line is an SVG laid under the text, so the text itself never changes.
 */
export function pen(text) {
  const el = h("span", { class: "pen" }, text);
  el.insertAdjacentHTML("beforeend", '<svg aria-hidden="true" viewBox="0 0 200 12" preserveAspectRatio="none"><path pathLength="1" vector-effect="non-scaling-stroke" d="M2 7 C40 3 78 10 118 6 S176 4 198 7"/></svg>');
  if (typeof window !== "undefined" && window.IntersectionObserver && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.classList.add("ink-wait");
    const io = new IntersectionObserver(([e]) => { if (!e.isIntersecting) return; io.disconnect(); el.classList.remove("ink-wait"); }, { threshold: 0.6 });
    requestAnimationFrame(() => io.observe(el));
  }
  return el;
}

/** The public pages' header links, the same on the landing page and the policy pages. */
export const PUBLIC_LINKS = (current = "") => [["/#rekaan", t("Koleksi"), current === "rekaan"], ["/#peribadi", t("Ciri")], ["/#urus", t("Pengurusan")], ["/#pakej", t("Pakej")], ["/#cetak", t("Cetakan")], ["/#video", t("Video gerak")], ["/#soalan", getLang() === "ta" ? "கேள்விகள்" : t("Soalan lazim")]];

/** A link that stays in the app (pushState) but is still a real link: new tab, copy address and keyboard all work. */
/** Back to the top of the current page: a smooth glide, or a jump when the visitor asks for reduced motion; any #section is dropped. */
export function toTop() {
  if (location.hash) history.replaceState(history.state, "", location.pathname + location.search);
  window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
export function navLink(go, href, label, props = {}) {
  return h("a", { href, ...props, onclick: (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    const url = new URL(href, location.href);
    if (url.origin !== location.origin) return;
    e.preventDefault();
    if (url.pathname === location.pathname && url.hash) { if (location.hash !== url.hash) location.hash = url.hash; else window.dispatchEvent(new HashChangeEvent("hashchange")); return; }
    // the page you are already on (the logo on the landing page, or on "Kad saya" once signed in): glide back to the top, no re-render
    if (url.pathname === location.pathname && url.search === location.search) { toTop(); return; }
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
  let frame = 0;
  const set = () => {
    frame = 0;
    const root = document.documentElement, max = root.scrollHeight - window.innerHeight;
    root.classList.toggle("scrolled", window.scrollY > 8);
    root.style.setProperty("--wk-read", String(max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0));   // the reading line
  };
  const later = () => { if (!frame) frame = requestAnimationFrame(set); };
  window.addEventListener("scroll", later, { passive: true });
  window.addEventListener("resize", later, { passive: true });
  set();
}

/** home: where the brand goes. Signed in, that is the customer's cards (Kad saya), not the marketing page.
 *  On a phone (899 px and below), as on Warkah Kenang: the bar keeps the brand, BM | EN and a menu button; the links and the account
 *  buttons move into a panel that drops from the bar. The panel's buttons stand in for the bar's own, so each keeps its one handler. */
export function siteHeader({ go, links = [], actions = [], home = "/", progress = false }) {
  watchScroll();
  const burger = h("button", { type: "button", class: "site-burger", "aria-label": t("Menu"), "aria-expanded": "false", "aria-controls": "site-menu" }, h("i"), h("i"), h("i"));
  const menu = h("div", { class: "site-menu", id: "site-menu", hidden: true });
  let header;
  const close = () => {
    if (!header?.classList.contains("menu-open")) return;
    burger.setAttribute("aria-expanded", "false"); header.classList.remove("menu-open"); document.documentElement.classList.remove("menu-lock");
    setTimeout(() => { if (!header.classList.contains("menu-open")) menu.hidden = true; }, 260);
  };
  const open = () => { menu.hidden = false; void menu.offsetWidth; burger.setAttribute("aria-expanded", "true"); header.classList.add("menu-open"); document.documentElement.classList.add("menu-lock"); };
  burger.addEventListener("click", () => (header.classList.contains("menu-open") ? close() : open()));
  const stand = (orig, k) => {
    const copy = orig.cloneNode(true);
    copy.removeAttribute("id"); copy.classList.remove("hide-sm", "slim", "quiet", "light");
    copy.classList.add(orig.classList.contains("primary") ? "sm-cta" : "sm-btn");
    copy.style.setProperty("--i", String(k));
    copy.addEventListener("click", (e) => { e.preventDefault(); close(); orig.click(); });
    return copy;
  };
  menu.append(
    ...links.map(([href, label, on], k) => { const a = navLink(go, href, label, { class: "sm-link", "aria-current": on ? "page" : null }); a.style.setProperty("--i", String(k)); a.addEventListener("click", close, true); return a; }),
    ...actions.map((a, k) => stand(a, links.length + k)));
  header = h("header", { class: "site-bar" },
    h("div", { class: "shell site-bar-in" },
      navLink(go, home, brandLock("maroon", "Warkah Kad"), { class: "brand", "aria-label": home === "/" ? t("Warkah Kad, laman utama") : t("Warkah Kad, kad saya") }),
      links.length ? h("nav", { class: "site-nav", "aria-label": t("Navigasi utama") }, ...links.map(([href, label, on]) => navLink(go, href, label, { "aria-current": on ? "page" : null }))) : null,
      h("div", { class: "site-actions" }, h("span", { class: "site-lang" }, langSwitch()), ...actions),
      links.length || actions.length ? burger : null),
    progress ? h("i", { class: "site-prog", "aria-hidden": "true" }) : null,
    menu);
  header.addEventListener("keydown", (e) => { if (e.key === "Escape" && header.classList.contains("menu-open")) { close(); burger.focus(); } });
  document.documentElement.classList.remove("menu-lock");   // a new page never starts locked
  // Check the actual translated links after fonts load and whenever the available width changes.
  const bar = header.querySelector(".site-bar-in");
  const fit = () => {
    if (!header.isConnected) return;
    header.classList.remove("compact");
    const compact = innerWidth < 900 || bar.scrollWidth > bar.clientWidth + 1;
    header.classList.toggle("compact", compact);
    if (!compact) close();
  };
  const observer = new ResizeObserver(() => {
    if (!header.isConnected) observer.disconnect();
    else fit();
  });
  observer.observe(bar);
  requestAnimationFrame(fit);
  document.fonts.ready.then(fit);
  return header;
}

/** The footer, as on Warkah Kenang: the brand, Laman, Terma & Polisi and Hubungi kami, then the business line. */
/**
 * The floating help button, as on Warkah Kenang: the wax seal at the bottom right of the public pages opens a small panel with
 * Warkah's e-mail (no WhatsApp or phone for now). Nothing is sent until the visitor chooses to; a click outside the panel or Escape closes it.
 */
function floatingContact() {
  const option = (svg, channel, value, href, newTab) => h("a", { class: "fc-link", href, ...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {}), "aria-label": `${channel}: ${value}` },
    h("span", { class: "fc-icon", "aria-hidden": "true", html: svg }), h("span", { class: "fc-value" }, h("small", {}, channel), h("span", {}, value)));
  const dialog = h("dialog", { class: "fc-dialog", "aria-labelledby": "fc-title", "aria-describedby": "fc-desc" },
    h("div", { class: "fc-head" },
      h("h2", { id: "fc-title", tabindex: "-1" }, t("Hubungi Warkah")),
      h("button", { type: "button", class: "fc-close", "aria-label": t("Tutup"), title: t("Tutup"), onclick: () => dialog.close() }, icon("close"))),
    h("p", { id: "fc-desc", class: "fc-desc" }, t("Ada soalan? Hubungi kami melalui e-mel.")),
    h("div", { class: "fc-options" },
      option(emailSvg, t("E-mel Warkah"), BUSINESS.email, `mailto:${BUSINESS.email}`, false)));
  const button = h("button", { type: "button", class: "fc-launch", "aria-label": t("Hubungi Warkah"), title: t("Hubungi Warkah"), "aria-haspopup": "dialog", "aria-expanded": "false",
    onclick: () => {
      if (dialog.open) return dialog.close();
      if (typeof dialog.showModal !== "function") return location.assign(`mailto:${BUSINESS.email}`);
      dialog.showModal(); dialog.querySelector("#fc-title").focus(); button.setAttribute("aria-expanded", "true");
    } }, h("img", { src: "/brand/seal-w.webp", alt: "", width: 64, height: 64, draggable: "false" }));
  dialog.addEventListener("close", () => { button.setAttribute("aria-expanded", "false"); if (button.isConnected) button.focus(); });
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
  return [button, dialog];
}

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
      col(t("Laman"), navLink(go, "/", t("Utama")), navLink(go, "/#pakej", t("Pakej")), navLink(go, "/#koleksi", t("Koleksi")), navLink(go, "/panduan", t("Panduan & alat")), navLink(go, "/app/cards", t("Log Masuk")), h("a", { href: "https://warkah.com.my/" }, "warkah.com.my")),
      col(t("Terma & Polisi"), navLink(go, POLICY_ROUTES.privacy, t("Notis Privasi")), navLink(go, POLICY_ROUTES.terms, t("Terma & Syarat")), navLink(go, POLICY_ROUTES.refund, t("Polisi Bayaran Balik"))),
      h("div", {}, h("strong", {}, t("Hubungi kami")),
        h("a", { href: `mailto:${BUSINESS.email}`, "aria-label": `${t("E-mel")}: ${BUSINESS.email}` }, contactIcon(emailSvg), BUSINESS.email),
        h("p", { class: "foot-place" }, contactIcon(locationSvg), h("span", {}, BUSINESS.address))),
      h("div", { class: "site-foot-small" },
        h("p", {}, `© ${new Date().getFullYear()} Warkah · ${BUSINESS.name} (${BUSINESS.registration} / ${BUSINESS.registrationAlternate})`))),
    ...floatingContact());
}
