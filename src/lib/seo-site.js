import kit from "@warkah/card-kit/catalogue.json";
import { seo, faqData } from "./seo.js";

// Warkah Kad's facts for search engines: who runs it, what it sells and for how much. The address is always the live one, so a
// staging copy or a laptop never claims to be the canonical page.
export const SITE = { origin: "https://kad.warkah.com.my", name: "Warkah Kad", image: "/brand/share.png" };

const ORG = {
  "@type": "Organization", "@id": "https://warkah.com.my/#org", name: "Warkah", legalName: "MYKARYA ENTERPRISE",
  url: SITE.origin + "/", logo: SITE.origin + "/brand/primary.png", email: "hello@warkah.com.my",
  address: { "@type": "PostalAddress", addressLocality: "Cyberjaya", addressRegion: "Selangor", addressCountry: "MY" },
  sameAs: ["https://www.instagram.com/warkahmy", "https://www.threads.com/@warkahmy", "https://www.tiktok.com/@warkah.my"]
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
