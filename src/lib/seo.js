// What search engines and link previews read about a page, the same file in Warkah Kad and Warkah Kenang (src/lib/seo.js in both:
// change them together). Each public page calls seo() once it is on screen; every other page (the account, a couple's own card or
// memory wall) calls privatePage(). The build (scripts/prerender.mjs) saves the public pages with these tags already in place, so a
// crawler reads them without running the app.

const ensure = (selector, make) => document.head.querySelector(selector) || document.head.appendChild(make());
const metaTag = (key, value) => {
  const attr = key.startsWith("og:") ? "property" : "name";
  const el = ensure(`meta[${attr}="${key}"]`, () => document.createElement("meta"));
  el.setAttribute(attr, key);
  el.setAttribute("content", value);
};
const dropTag = (selector) => document.head.querySelector(selector)?.remove();

/**
 * site: { origin: "https://kad.warkah.com.my", name: "Warkah Kad", image: "/brand/primary.png" }
 * page: { path: "/terma", title, description, image?, data?: [schema.org objects for this page] }
 */
export function seo(site, { path, title, description, image = site.image, data = [] }) {
  const url = site.origin + path;
  document.title = title;
  metaTag("description", description);
  metaTag("robots", "index, follow, max-image-preview:large");
  metaTag("og:type", "website");
  metaTag("og:site_name", site.name);
  metaTag("og:locale", "ms_MY");
  metaTag("og:url", url);
  metaTag("og:title", title);
  metaTag("og:description", description);
  metaTag("og:image", new URL(image, site.origin).href);
  metaTag("twitter:card", "summary_large_image");
  ensure('link[rel="canonical"]', () => Object.assign(document.createElement("link"), { rel: "canonical" })).href = url;
  const ld = ensure('script#seo-data', () => Object.assign(document.createElement("script"), { id: "seo-data", type: "application/ld+json" }));
  ld.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": data });
}

/** A page that is nobody's business but its owner's: kept out of search results and without a canonical address. */
export function privatePage(title) {
  if (title) document.title = title;
  metaTag("robots", "noindex, nofollow");
  dropTag('link[rel="canonical"]');
  dropTag("script#seo-data");
}

/** Questions and answers from a FAQ on the page, for a FAQPage. `items` are the <details> (or other) elements, read as shown. */
export function faqData(items, question, answer) {
  const mainEntity = [...items].map((item) => ({
    "@type": "Question",
    name: item.querySelector(question)?.textContent.trim(),
    acceptedAnswer: { "@type": "Answer", text: item.querySelector(answer)?.textContent.trim() }
  })).filter((q) => q.name && q.acceptedAnswer.text);
  return mainEntity.length ? { "@type": "FAQPage", mainEntity } : null;
}
