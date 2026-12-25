import kit from "@warkah/card-kit/catalogue.json";
import { seo, faqData } from "./seo.js";
import { getLang } from "./i18n.js";

// Warkah Kad's facts for search engines: who runs it, what it sells and for how much. The address is always the live one, so a
// staging copy or a laptop never claims to be the canonical page.
export const SITE = { origin: "https://kad.warkah.com.my", name: "Warkah Kad", image: "/brand/share.png" };

const ORG = {
  "@type": "Organization", "@id": "https://warkah.com.my/#org", name: "Warkah", legalName: "MYKARYA ENTERPRISE",
  url: "https://warkah.com.my/", logo: SITE.origin + "/brand/primary.png", email: "hello@warkah.com.my",
  address: { "@type": "PostalAddress", addressLocality: "Cyberjaya", addressRegion: "Selangor", addressCountry: "MY" },
  sameAs: ["https://www.instagram.com/warkah.my", "https://www.threads.com/@warkah.my", "https://www.tiktok.com/@warkah.my"]
};
const WEBSITE = { "@type": "WebSite", "@id": SITE.origin + "/#site", url: SITE.origin + "/", name: SITE.name, inLanguage: "ms-MY", publisher: { "@id": ORG["@id"] } };
const prices = kit.tiers.map((x) => x.priceRM);
const APP = {
  "@type": "WebApplication", "@id": SITE.origin + "/#app", name: "Warkah Kad", url: SITE.origin + "/",
  applicationCategory: "LifestyleApplication", operatingSystem: "Web", inLanguage: "ms-MY", provider: { "@id": ORG["@id"] },
  description: "Pembina kad kahwin digital: pilih rekaan, isi butiran majlis, kongsi satu pautan dengan RSVP, ucapan tetamu, lokasi dan atur cara.",
  offers: { "@type": "AggregateOffer", priceCurrency: "MYR", lowPrice: 0, highPrice: Math.max(...prices), offerCount: kit.tiers.length + 1,
    offers: [{ "@type": "Offer", name: "Bina dan pratonton", price: 0, priceCurrency: "MYR" },
      ...kit.tiers.map((x) => ({ "@type": "Offer", name: `Pakej ${x.label}`, price: x.priceRM, priceCurrency: "MYR", description: x.note }))] }
};

/** The landing page; `faq` are the FAQ's <details> on the page. */
export function homeSeo(faq, t) {
  seo(SITE, {
    path: "/",
    title: t("Kad Kahwin Digital Percuma dengan RSVP · Warkah Kad"),
    description: t("Bina kad kahwin digital sendiri, percuma untuk mula: pilih rekaan, isi butiran, kongsi satu pautan dengan RSVP, ucapan dan lokasi. Bayar sekali dari RM{p}.", { p: Math.min(...prices) }),
    data: [ORG, WEBSITE, APP, faqData(faq, "summary", "p")].filter(Boolean)
  });
}

/** A policy page. */
export function policySeo(path, title, intro) {
  const description = intro.length > 158 ? intro.slice(0, 157).replace(/\s+\S*$/, "") + "…" : intro;
  seo(SITE, { path, title: `${title} · Warkah Kad`, description, data: [ORG, WEBSITE,
    { "@type": "WebPage", "@id": SITE.origin + path, url: SITE.origin + path, name: title, inLanguage: "ms-MY", isPartOf: { "@id": WEBSITE["@id"] } }] });
}

const crumbs = (...items) => ({ "@type": "BreadcrumbList", itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE.origin + path })) });

// /panduan's title and description in each language. The Malay is what the build saves and search engines read; the others are for
// the tab and a link copied while browsing in that language. The schema.org data stays in Malay, like the saved page.
const GUIDES_INDEX = {
  ms: ["Panduan & Alat Kad Kahwin · Warkah Kad", "Alat percuma dan panduan ringkas untuk kad kahwin: perancang tarikh jemputan, penulis mesej WhatsApp, contoh ayat kad kahwin dan bila patut menghantarnya."],
  en: ["Wedding Card Guides & Tools · Warkah Kad", "Free tools and short guides for wedding cards: an invitation timeline planner, a WhatsApp message writer, wedding card wording and when to send it."],
  zh: ["喜帖指南与工具 · Warkah Kad", "喜帖免费工具与简明指南：请柬时间规划器、WhatsApp 邀请讯息生成器、喜帖用语范例，以及什么时候该发喜帖。"],
  ta: ["திருமண அட்டை வழிகாட்டிகளும் கருவிகளும் · Warkah Kad", "திருமண அட்டைக்கான இலவசக் கருவிகளும் சுருக்கமான வழிகாட்டிகளும்: அழைப்பிதழ் கால அட்டவணை, WhatsApp அழைப்புச் செய்தி எழுதி, அழைப்பிதழ் வாசக மாதிரிகள், எப்போது அனுப்ப வேண்டும் என்பது."]
};

/** /panduan: the list of guides and tools. */
export function guidesIndexSeo(guides) {
  const path = "/panduan";
  const [title, description] = GUIDES_INDEX[getLang()] || GUIDES_INDEX.ms;
  seo(SITE, { path, title, description,
    data: [ORG, WEBSITE, { "@type": "CollectionPage", "@id": SITE.origin + path, url: SITE.origin + path, name: "Panduan & alat", inLanguage: "ms-MY", isPartOf: { "@id": WEBSITE["@id"] },
      hasPart: guides.map((g) => ({ "@type": g.tool ? "WebPage" : "Article", name: g.ms.title, url: `${SITE.origin}${path}/${g.slug}` })) },
      crumbs(["Warkah Kad", "/"], ["Panduan & alat", path])] });
}

// A guide's page is described in the language its text is in (`d` below). The build saves it in Bahasa Melayu, so search engines read
// ms-MY; a visitor who switched to English, Chinese or Tamil gets the same page, its title and description, in theirs.
const IN_LANGUAGE = { ms: "ms-MY", en: "en-MY", zh: "zh-Hans-MY", ta: "ta-MY" };

/** One guide or tool under /panduan; `d` is its text in the language on screen. */
export function guideSeo(item, d) {
  const path = `/panduan/${item.slug}`, url = SITE.origin + path;
  const inLanguage = IN_LANGUAGE[getLang()] || "ms-MY";
  const page = item.tool
    ? { "@type": "WebPage", "@id": url, url, name: d.title, description: d.description, inLanguage, isPartOf: { "@id": WEBSITE["@id"] } }
    : { "@type": "Article", "@id": url, url, headline: d.title, description: d.description, inLanguage, image: new URL(item.pic, SITE.origin).href,
      author: { "@id": ORG["@id"] }, publisher: { "@id": ORG["@id"] }, mainEntityOfPage: url, isPartOf: { "@id": WEBSITE["@id"] } };
  seo(SITE, { path, title: `${d.title} · Warkah Kad`, description: d.description, data: [ORG, WEBSITE, page, crumbs(["Warkah Kad", "/"], ["Panduan & alat", "/panduan"], [d.title, path])] });
}
