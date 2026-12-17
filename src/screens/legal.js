import "../landing.css";
import { h } from "../lib/dom.js";
import { t, getLang } from "../lib/i18n.js";
import { siteFooter, siteHeader, navLink } from "../lib/chrome.js";
import { LEGAL, LEGAL_UPDATED_LABEL, PRIVACY_UPDATED } from "../lib/legal-content.js";

// /privasi (privacy notice) and /terma (terms of service). The text lives in src/lib/legal-content.js.
function legalPage({ go }, kind) {
  // The privacy notice is written in both languages and follows the BM | EN switch (?lang=en still opens it in English).
  // The terms are in Malay only: in English the page says so above them.
  const wantsEn = getLang() === "en" || new URLSearchParams(location.search).get("lang") === "en";
  const en = kind === "privacy" && wantsEn;
  const doc = en ? LEGAL.privacyEn : LEGAL[kind];
  const other = kind === "privacy" ? "/terma" : "/privasi";
  document.title = `${doc.title} · Warkah Kad`;
  const numbered = doc.sections.filter((s) => s.h);
  const link = (path) => (e) => { e.preventDefault(); go(path); };
  return h("div", { class: "site" },
    siteHeader({ go, links: [["/#koleksi", t("Koleksi")], ["/#pakej", t("Pakej")]], actions: [navLink(go, "/app/cards", t("Log masuk"), { class: "btn quiet slim" })] }),
    h("main", { class: "legal" }, h("div", { class: "legal-wrap" },
      h("article", { class: "legal-paper", lang: en ? "en" : "ms" },
        h("img", { class: "legal-seal", src: "/brand/seal.webp", alt: "", width: 72, height: 72 }),
        h("h1", {}, doc.title),
        kind === "terms" && wantsEn ? h("p", { class: "legal-intro", lang: "en" }, "These terms are published in Bahasa Malaysia.") : null,
        h("p", { class: "legal-date" }, en ? "Updated " + PRIVACY_UPDATED : "Dikemas kini pada " + (kind === "privacy" ? "15 Disember 2026" : LEGAL_UPDATED_LABEL)),
        h("p", { class: "legal-intro" }, doc.intro),
        h("nav", { class: "legal-toc", "aria-label": en ? "Contents" : t("Kandungan") }, h("ol", {}, numbered.map((s) => h("li", {}, h("a", { href: `#${s.id}`, onclick: (e) => { e.preventDefault(); document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" }); } }, s.h))))),
        ...doc.sections.map((s) => h("section", { id: s.id },
          s.h ? h("h2", {}, s.h) : null,
          ...(s.p || []).map((text) => h("p", {}, text)),
          s.ul ? h("ul", {}, s.ul.map((item) => h("li", {}, item))) : null)),
        h("p", { class: "legal-other" }, h("a", { href: other, onclick: link(other) }, kind === "privacy" ? t("Baca Terma Perkhidmatan") : t("Baca Notis Privasi")))))),
    siteFooter({ go }));
}

export const privacyPage = (ctx) => legalPage(ctx, "privacy");
export const termsPage = (ctx) => legalPage(ctx, "terms");
