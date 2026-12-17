import { policySeo } from "../lib/seo-site.js";
import "../landing.css";
import { h, icon } from "../lib/dom.js";
import { t, getLang } from "../lib/i18n.js";
import { siteFooter, siteHeader, navLink, PUBLIC_LINKS } from "../lib/chrome.js";
import { LEGAL, LEGAL_UPDATED_LABEL, POLICY_ROUTES } from "../lib/legal-content.js";

// /privasi, /terma and /terma/bayaran-balik: the three policies, laid out as on Warkah Kenang. The text, in both languages, lives in
// src/lib/legal-content.js and follows the BM | EN switch (?lang=en still opens a policy in English).
const ICONS = ["user", "lock", "frame", "eye", "heart", "envelope", "share", "clock", "check", "edit", "undo"];

function policyPage({ go }, kind) {
  const lang = getLang() === "en" || new URLSearchParams(location.search).get("lang") === "en" ? "en" : "ms";
  const doc = LEGAL[kind][lang];
  policySeo(location.pathname.replace(/\/$/, "") || "/", doc.title, doc.intro);
  const labels = { privacy: t("Notis Privasi"), terms: t("Terma & Syarat"), refund: t("Polisi Bayaran Balik") };
  // Notis Privasi | Terma & Syarat | Polisi Bayaran Balik: one tab each, the open one in black
  const tabs = h("nav", { class: "legal-tabs", "aria-label": t("Polisi Warkah") },
    ...Object.entries(POLICY_ROUTES).map(([key, href]) => navLink(go, href, labels[key], { "aria-current": key === kind ? "page" : null })));
  const toSection = (id) => (e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const toc = h("nav", { class: "legal-toc", "aria-label": t("Kandungan") },
    h("ol", {}, ...doc.sections.map((s, i) => h("li", {}, h("a", { href: `#${s.id}`, onclick: toSection(s.id) }, icon(ICONS[i % ICONS.length]), h("span", {}, s.h))))));
  return h("div", { class: "site" },
    siteHeader({ go, progress: true, links: PUBLIC_LINKS(), actions: [navLink(go, "/app/cards", t("Log masuk"), { class: "btn quiet slim" }), navLink(go, "/#koleksi", t("Mula percuma"), { class: "btn primary slim hide-sm" })] }),
    h("main", { class: "legal" }, h("div", { class: "legal-wrap" },
      h("article", { class: "legal-paper", lang },
        h("img", { class: "legal-seal", src: "/brand/seal.webp", alt: "", width: 72, height: 72 }),
        h("h1", {}, doc.title),
        h("p", { class: "legal-date" }, `${t("Dikemas kini")}: ${LEGAL_UPDATED_LABEL[lang]}`),
        tabs,
        h("p", { class: "legal-intro" }, doc.intro),
        toc,
        ...doc.sections.map((s, i) => h("section", { id: s.id },
          h("h2", {}, icon(ICONS[i % ICONS.length]), s.h),
          ...(s.p || []).map((text) => h("p", {}, text)),
          s.ul ? h("ul", {}, ...s.ul.map((item) => h("li", {}, item))) : null))))),
    siteFooter({ go }));
}

export const privacyPage = (ctx) => policyPage(ctx, "privacy");
export const termsPage = (ctx) => policyPage(ctx, "terms");
export const refundPage = (ctx) => policyPage(ctx, "refund");
