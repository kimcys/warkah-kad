import "../landing.css";
import "../guides.css";
import { t } from "../lib/i18n.js";
import { h } from "../lib/dom.js";
import { siteFooter, siteHeader, navLink, PUBLIC_LINKS } from "../lib/chrome.js";
import { guideArticle, guideIndex, inLang, whatsappTool, timelineTool } from "../lib/guides-kit.js";
import { GUIDES, MASCOT } from "../lib/guides-content.js";
import { guideSeo, guidesIndexSeo } from "../lib/seo-site.js";

// /panduan and /panduan/<slug>: Warkah Kad's guides and tools (the content: src/lib/guides-content.js; the layout and the tools:
// src/lib/guides-kit.js, shared with Warkah Kenang). Returns null for an address that is not one of them.
const TOOLS = { timeline: () => timelineTool(), whatsapp: () => whatsappTool({ sampleLink: "https://kad.warkah.com.my/aiman-alyana" }) };

const frame = (go, main) => h("div", { class: "site" },
  siteHeader({ go, progress: true, links: PUBLIC_LINKS(), actions: [navLink(go, "/app/cards", t("Log masuk"), { class: "btn quiet slim" }), navLink(go, "/#koleksi", t("Mula percuma"), { class: "btn primary slim hide-sm" })] }),
  h("main", { id: "main" }, main),
  siteFooter({ go }));

export function guidesPage({ go, slug }) {
  if (!slug) {
    guidesIndexSeo(GUIDES);
    return frame(go, guideIndex({ go, items: GUIDES, mascot: MASCOT }));
  }
  const item = GUIDES.find((g) => g.slug === slug);
  if (!item) return null;
  const d = inLang(item);
  guideSeo(item, d);
  // read next: the other guides, tools after guides when this is a guide and the other way round
  const related = GUIDES.filter((g) => g !== item).sort((a, b) => (Boolean(a.tool) === Boolean(item.tool)) - (Boolean(b.tool) === Boolean(item.tool))).slice(0, 3);
  return frame(go, guideArticle({ go, item, tools: TOOLS, related }));
}
