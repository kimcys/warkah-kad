import "../vendor/warkah-ui/tokens.css";
import "./style.css";
import { h } from "./lib/dom.js";
import { t } from "./lib/i18n.js";
import { privatePage } from "./lib/seo.js";
import { adminApp } from "./lib/pwa.js";   // also listens for the browser's install offer from the first moment

// Routes:  /  the landing page     /panduan  /panduan/<slug>  the guides and tools     /privasi  /terma  /terma/bayaran-balik  the privacy notice, terms and refund policy     /app  the customer's pages (sign-in, then /app/cards: the builder)
// Anything else is a card address (served by the Worker before this app ever loads) or not found.
const app = document.getElementById("app");
let renderToken = 0;

export function go(path) {
  const before = location.pathname;
  history.pushState({}, "", path);
  if (new URL(path, location.href).pathname === before && path.includes("#") && before === "/") { window.dispatchEvent(new HashChangeEvent("hashchange")); return; }
  window.scrollTo(0, 0);
  return render();
}
// a change of the #section alone is the page's own business (the landing page glides to the section): only a new path renders again
let renderedPath = location.pathname + location.search;
window.addEventListener("popstate", () => {
  const now = location.pathname + location.search;
  if (now === renderedPath && location.hash) return;
  render();
});

async function render() {
  const token = ++renderToken;
  renderedPath = location.pathname + location.search;
  const path = location.pathname;
  const [slug = ""] = path.split("/").filter(Boolean);
  // a public page swaps in for what is on screen (perhaps the build's saved copy of it) only once it is ready: no blank moment
  const isPublic = slug === "" || slug === "privasi" || slug === "terma" || slug === "panduan";
  if (!isPublic) app.replaceChildren();
  if (slug !== "app") adminApp(false);   // the staff app is offered on /app/admin only (account.js turns it on there)
  privatePage("Warkah Kad");   // until a public page (the landing page, a policy) says otherwise
  if (slug === "") {
    const { landing } = await import("./screens/landing.js");
    if (token !== renderToken) return;
    app.replaceChildren(landing({ go }));
    return;
  }
  if (slug === "privasi" || slug === "terma") {
    const { privacyPage, termsPage, refundPage } = await import("./screens/legal.js");
    if (token !== renderToken) return;
    const page = slug === "privasi" ? privacyPage : path.replace(/\/$/, "") === "/terma/bayaran-balik" ? refundPage : termsPage;
    app.replaceChildren(page({ go }));
    window.scrollTo(0, 0);
    return;
  }
  if (slug === "panduan") {
    const { guidesPage } = await import("./screens/guides.js");
    if (token !== renderToken) return;
    const page = guidesPage({ go, slug: path.split("/").filter(Boolean)[1] || "" });
    if (page) { app.replaceChildren(page); return; }
    app.replaceChildren();
  }
  if (slug === "app") {
    privatePage(t("Kad saya") + " · Warkah Kad");
    const { account } = await import("./screens/account.js");
    if (token !== renderToken) return;
    app.append(account({ go, path: path.split("/").filter(Boolean).slice(1) }));
    return;
  }
  app.append(h("main", { class: "not-found" }, h("img", { src: "/brand/seal.webp", alt: "", width: 72, height: 72 }), h("h1", {}, t("Halaman tidak dijumpai")), h("p", { class: "quiet" }, t("Alamat ini tiada kad yang diterbitkan.")), h("a", { class: "btn light", href: "/" }, t("Ke laman utama"))));
}

// BM | EN: the open page is drawn again in the new language, where it is (the account pages keep their place from the address)
window.addEventListener("kad:lang", () => { const y = window.scrollY; render().then(() => window.scrollTo(0, y)); });

render();
