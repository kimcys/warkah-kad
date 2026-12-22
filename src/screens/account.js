import { securityDialog } from "../lib/security-dialog.js";
import kit from "@warkah/card-kit/catalogue.json";
import { h, icon } from "../lib/dom.js";
import { getApi } from "../lib/api.js";
import { t } from "../lib/i18n.js";
import { siteHeader, navLink } from "../lib/chrome.js";
import { printArtwork, filmArtwork, artImage, designFor, designLine, loadDesigns, toneOf } from "../lib/catalog.js";
import { signInView } from "./signin.js";
import { staffView } from "./staff.js";
import { adminApp } from "../lib/pwa.js";

// The owner's side, at /app: sign in with an emailed code, then Kad saya (/app/cards ...).
// Every page carries Warkah Kad's own header (brand, Koleksi, Kad saya, the way out), then its own title row.
export function account({ go, path = [] }) {
  const api = getApi();
  const view = h("div", { class: "acct" });
  let currentUser = null;
  const show = (...nodes) => { view.replaceChildren(...nodes); window.scrollTo(0, 0); };
  const signOut = h("button", { type: "button", class: "btn quiet slim", onclick: async () => { await api.signOut(); signIn(); } }, t("Log keluar"));
  const bar = () => siteHeader({ go, home: currentUser ? "/app/cards" : "/",
    links: currentUser ? [["/app/cards", t("Kad saya"), location.pathname.startsWith("/app/cards")], ["/app/koleksi", t("Koleksi"), location.pathname.startsWith("/app/koleksi")]] : [["/#koleksi", t("Koleksi")], ["/#pakej", t("Pakej")]],
    actions: [currentUser?.role === "admin" ? navLink(go, "/app/admin", "Admin", { class: "btn quiet slim" }) : null, currentUser ? h("button", { class: "btn quiet slim", type: "button", onclick: () => securityDialog(api) }, t("Keselamatan")) : null, currentUser ? signOut : null].filter(Boolean) });
  const page = (...nodes) => h("div", { class: "page" }, bar(), h("main", { class: "ws", id: "main" }, ...nodes));
  // Kept for the screens that ask for it: every owner page now uses the workspace width (1120 px), forms stay a reading column inside it.
  const wide = (el) => (el.classList.add("wide"), el);
  /** The title row: an optional way back, an overline, the page title and actions on the right. */
  const header = (title, back, right, overline = "") => h("div", { class: "title-row" },
    h("div", { class: "title-copy" },
      back ? h("button", { type: "button", class: "back", onclick: back }, icon("back"), typeof back.label === "string" ? back.label : t("Kembali")) : null,
      overline ? h("p", { class: "overline" }, overline) : null,
      h("h1", { tabindex: "-1" }, title)),
    right ? h("div", { class: "actions" }, right) : null);
  const waiting = (title) => page(header(title), h("div", { class: "loading", role: "status" }, h("span", { class: "spinner", "aria-hidden": "true" }), t("Memuatkan…")));

  /** What the visitor chose before signing in, shown beside the form: the design and the package. */
  function chosenAside() {
    const q = new URLSearchParams(location.search);
    const theme = q.get("theme");
    if (path[0] !== "cards" || path[1] !== "new" || !theme) return null;
    const tier = kit.tiers.find((x) => x.id === q.get("tier"));
    const box = h("div", { class: "auth-choice" });
    loadDesigns().then((list) => {
      const d = designFor(list, theme);
      if (!d) return;
      box.replaceChildren(
        h("div", { class: "auth-art", style: `--tone:${toneOf(d)}` }, q.get("product") === "video" ? filmArtwork(d, { hd: true }) : ["pdf", "print"].includes(q.get("product")) ? printArtwork(d) : artImage(d, { alt: t("Rekaan {name}", { name: d.name }), lazy: false })),
        h("p", { class: "overline" }, t("Pilihan anda")),
        h("h2", {}, d.name), h("p", { class: "quiet" }, [designLine(d), tier ? t("Pakej {tier}", { tier: tier.label }) : ""].filter(Boolean).join(" · ")),
        h("p", { class: "quiet" }, t("Pilihan ini disimpan semasa anda log masuk. Draf hanya dicipta selepas anda mengesahkannya.")));
    });
    return box;
  }

  function signIn() {
    currentUser = null;
    const creating = path[0] === "cards" && path[1] === "new";
    show(page(signInView({
      eyebrow: creating ? t("Langkah seterusnya") : t("Kad saya"),
      title: creating ? t("Log masuk untuk mula membina") : t("Log masuk ke Kad saya"),
      emailCode: api.emailCode, google: api.google, error: googleProblem(), onDone: start, aside: chosenAside()
    })));
  }

  /** A Google sign-in that did not finish comes back with ?google=<reason>: say why once, and take it out of the address. */
  function googleProblem() {
    const url = new URL(location.href);
    const reason = url.searchParams.get("google");
    if (!reason) return "";
    url.searchParams.delete("google");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    return {
      cancelled: t("Log masuk Google dibatalkan. Cuba lagi atau guna e-mel."),
      staff: t("Akaun kakitangan log masuk dengan kod e-mel dan aplikasi pengesah."),
      unavailable: t("Log masuk Google tidak tersedia sekarang. Guna e-mel."),
      rate_limited: t("Terlalu banyak percubaan. Cuba lagi nanti.")
    }[reason] || t("Log masuk Google tidak berjaya. Cuba lagi atau guna e-mel.");
  }

  async function start() {
    show(waiting(t("Kad saya")));
    try { currentUser = await api.whenAuth(); } catch (e) {
      console.error(e);
      show(page(header(t("Kad saya")), h("div", { class: "notice error", role: "alert" }, icon("alert"), h("span", { class: "msg" }, h("strong", {}, t("Tidak dapat menyemak log masuk.")), h("span", {}, t("Semak sambungan anda dan cuba lagi.")))), h("button", { class: "btn light", onclick: start }, t("Cuba lagi"))));
      return;
    }
    if (!currentUser) return signIn();
    route();
  }

  function route() {
    const ctx = { api, go, show, page, header, waiting, signIn, view, wide, user: currentUser };
    const [section, ...rest] = path;
    adminApp(section === "admin" && currentUser?.role === "admin");   // the staff app (manifest, icon) on /app/admin only
    if (section === "admin") return staffView(ctx);
    if (section === "requests") return import("./custom.js").then((m) => m.requestsView(ctx, new URLSearchParams(location.search).get("card") || ""));
    if (section === "cards") return import("./cards.js").then((m) => m.cardsView(ctx, rest));
    if (section === "koleksi") return import("./landing.js").then(({ catalogView, openDesign }) => {   // the catalogue, inside the signed-in pages
      document.title = t("Koleksi reka bentuk") + " · Warkah Kad";
      const useDesign = (d, product = "digital") => go(`/app/cards/new?${new URLSearchParams({ theme: d.theme, product })}`);
      show(page(catalogView({ go, inApp: true, detail: (d) => openDesign(d, { onUse: useDesign }) })));
    });
    go("/app/cards");   // /app on its own is the list of cards
  }

  void start();
  return view;
}
