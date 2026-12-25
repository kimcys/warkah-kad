import { complexionFields, wardrobeFields } from "../lib/appearance-fields.js";
import { hostFields } from "../lib/host-fields.js";
import { ceremonyFields, printCalendar } from "../lib/print-fields.js";
import { defaultEcard, printProduct } from "../../shared/print-details.js";
import { wordingEditor } from "../lib/wording.js";
import { supportsCeremony, resolveWording } from "@warkah/card-kit";
// Owner routes under /app/cards
//   /app/cards                  Kad saya: every card with its design, couple, status and what is left
//   /app/cards/new              a new card: pick a design (or arrive with ?theme= from the public catalogue), confirm product and options, create once
//   /app/cards/<id>             one card: Edit maklumat, Pautan kad, Ucapan & RSVP and (when chosen) Hadiah
//   /app/cards/<id>/<step>      the editor: six steps, autosave, the design sample beside the form; the sixth step is Pautan kad
//   /app/cards/<id>/guests      responses kept in the account (moderation, history while unpublished)
//   /app/cards/<id>/hadiah      the gift list and its claims
// What is a valid card, what is missing and what each step asks comes from @warkah/card-kit; the rules of the form are in lib/card-form.js.
import "../landing.css";
import "../cards.css";
import { CARD_LIMIT } from "../../shared/card-limit.js";
import { ASSET_RULES, effectiveFeatures, isNoop, mergePatch, suggestSlug, venueArtFor } from "@warkah/card-kit";
import { h, icon, toast } from "../lib/dom.js";
import { BUSINESS } from "../lib/business.js";
import { getLang, t } from "../lib/i18n.js";
import { openSheet } from "../lib/sheet.js";
import { isSignedOut } from "../lib/session.js";
import { printArtwork, filmArtwork, artImage, designFor, designLine, designTile, FAMILIES, loadDesigns, matches, releaseTiles, themeCoverUrl, toneOf } from "../lib/catalog.js";
import { cardErrorMessage, createAutosaver, expiryText, removalText, publishGate, publishPanelState, previewPanelState, previewWorking, nextGiftId, versionedUrl, progressText, readValue, savedText, stepFields, stepStats, writeValue } from "../lib/card-form.js";
import { eventSchedule, ayatField, culturePill, renderField } from "../lib/card-fields.js";
import { liveCard } from "../lib/live-card.js";
import { designLive } from "../lib/design-live.js";
import { packPicker, rememberQuantity, printSummary, orderPanel, packagePanel, paymentPage, pdfPanel } from "../lib/pay-panel.js";
import { featureToggles, galleryField, giftsField, imageBox } from "../lib/card-media.js";
import { PrepError, prepMessage, prepareImage } from "../lib/image-prep.js";
import { deliveryShort } from "../lib/print-prices.js";
// the design details dialog lives with the public catalogue: loaded when first opened (a static import would tie the chunks in a cycle)
const openDesign = (...args) => import("./landing.js").then((m) => m.openDesign(...args));

const STATUS_LABEL = { in_progress: "Sedang diproses", completed: "Tempahan selesai", draft: "Draf", paid: "Diaktifkan", live: "Diterbitkan", archived: "Diarkibkan" };
const SECTION_HEADINGS = {
  "couple.groom.full": "Pengantin lelaki", "couple.bride.full": "Pengantin perempuan", "couple.first": "Susunan nama", "host.parents": "Ibu bapa",
  "date.start": "Tarikh dan masa", "venue.name": "Tempat", "aturcara": "Atur cara majlis", "contacts": "Untuk dihubungi", "rsvp.maxGuests": "RSVP",
  "ayat.ref": "Ayat Al-Quran", "gifts.items": "Senarai hadiah", "duitnow.image": "DuitNow", "dressCode.colors": "Tema warna / pakaian",
  "theme": "Rekaan", "palette": "Warna", "couple.face.groom": "Wajah pengantin", "music.src": "Muzik latar"
};
const STEP_INTRO = {
  pasangan: "Nama penuh, nama pendek dan tuan rumah yang menjemput tetamu.",
  majlis: "Tarikh, tempat, arah ke lokasi, atur cara dan RSVP.",
  gaya: "Rekaan, wajah pengantin, nama ibu bapa, potret dan muzik.",
  gambar: "Muat naik dan susun gambar untuk galeri kad anda.",
  tambahan: "Pilih bahagian yang muncul dalam kad anda. Jawapan yang telah diisi kekal walaupun bahagian dimatikan.",
  terbit: "Semak maklumat, alamat dan pratonton kad anda, kemudian terbitkan dan kongsi."
};
// What happens after payment for a PDF, printed cards or the video. Said once only: on the last step, "Semak & bayar", the page that goes on to CHIP.
const proofNote = (product) => product === "print"
  ? t("Termasuk e-kad PDF percuma. Warkah akan hantar draf melalui WhatsApp untuk semakan dan sehingga 3 pusingan pindaan. Kami hanya mencetak selepas anda sahkan.")
  : product === "video" ? t("Warkah akan hantar draf video melalui WhatsApp untuk semakan. Anda boleh minta sehingga 3 pusingan pindaan. Selepas anda sahkan, video sedia dimuat turun di halaman kad.")
  : t("Warkah akan hantar e-kad PDF melalui WhatsApp untuk semakan. Anda boleh minta sehingga 3 pusingan pindaan.");
const productLabel = (product) => ({ pdf: t("PDF sahaja"), print: t("Kad fizikal"), video: t("Video gerak") })[product] || "";

/** /app/cards, /app/cards/new, /app/cards/<id>, /app/cards/<id>/<step|guests|hadiah> */
export function cardsView(ctx, rest = []) {
  const [a, b] = rest;
  if (!a) return cardsHome(ctx);
  if (a === "new") return newCard(ctx);
  if (!b) return cardOverview(ctx, a);
  if (b === "guests") return import("./guests.js").then((m) => m.guestsView(ctx, a));
  if (b === "hadiah") return giftsView(ctx, a);
  if (b === "bayaran" && rest[2]) return paymentPage(ctx, a, rest[2]);   // back from CHIP
  return cardEditor(ctx, a, b);
}

const failed = (ctx, e, retry, title = t("Kad saya")) => {
  if (isSignedOut(e)) return ctx.signIn();
  console.error(e);
  ctx.show(ctx.page(ctx.header(title, backTo(ctx, "/app/cards", t("Kad saya"))),
    h("div", { class: "notice error", role: "alert" }, icon("alert"), h("span", { class: "msg" }, h("strong", {}, e?.status === 404 ? t("Kad ini tidak ditemui.") : t("Tidak dapat memuatkan kad anda.")), h("span", {}, t("Semak sambungan anda dan cuba lagi.")))),
    h("div", { class: "actions" }, h("button", { class: "btn light", onclick: retry }, t("Cuba lagi")))));
};
/** A "back" handler for the title row, carrying its own label. */
const backTo = (ctx, path, label) => Object.assign(() => ctx.go(path), { label });
const statusBadge = (status) => h("span", { class: `badge ${status}` }, t(STATUS_LABEL[status] || status));
const percent = (c) => (c.completeness?.total ? Math.round((100 * c.completeness.done) / c.completeness.total) : 0);
const linkTo = (ctx, path, ...kids) => h("a", { href: path, onclick: (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); ctx.go(path); } }, ...kids);
/** A link the customer typed, only if it is a web address (http or https): never javascript:, data: or anything else a click would run. */
const webLink = (url) => { try { const u = new URL(String(url ?? "").trim()); return u.protocol === "https:" || u.protocol === "http:" ? u.href : ""; } catch { return ""; } };
const copyText = async (text) => { try { await navigator.clipboard.writeText(text); toast(t("Pautan disalin")); } catch { window.prompt(t("Salin pautan ini"), text); } };
/** Sunday, 30 May 2030 from the card's ISO start, in Malaysian wall time. */
const eventDate = (iso, lang = "ms") => { const d = new Date(iso || ""); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(lang === "en" ? "en-MY" : "ms-MY", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kuala_Lumpur" }); };

/* ---------- Kad saya ---------- */

async function cardsHome(ctx) {
  const { api, show, page, header, waiting, go } = ctx;
  show(waiting(t("Kad saya")));
  let cards, designs;
  try { [cards, designs] = await Promise.all([api.listCards(), loadDesigns()]); } catch (e) { return failed(ctx, e, () => cardsHome(ctx)); }
  const full = cards.length >= CARD_LIMIT;
  const askDelete = (card) => openSheet((close) => {
    const err = h("p", { class: "err", role: "alert" });
    const remove = h("button", { type: "button", class: "btn danger delete-confirm", onclick: async () => {
      remove.disabled = true;
      try {
        await api.deleteCard(card.id);
        close();
        toast(t("Kad dipadam"));
        await cardsHome(ctx);
      } catch (e) {
        remove.disabled = false;
        if (isSignedOut(e)) { close(); return ctx.signIn(); }
        err.textContent = cardErrorMessage(e);
      }
    } }, t("Padam kad"));
    return h("div", { class: "group" },
      h("h2", { class: "sec" }, t("Padam {name}?", { name: card.names || card.slug })),
      h("p", {}, t("Kad, gambar, ucapan dan RSVP akan dipadam. Pautan kad akan berhenti berfungsi. Tindakan ini tidak boleh dibatalkan.")),
      // an order still in progress: say plainly what deleting does to it
      card.orderStatus === "in_progress" ? h("p", { class: "quiet" }, t("Kad ini ada tempahan yang belum selesai. Selepas dipadam, anda tidak lagi boleh melihat atau memuat turunnya di sini. E-mel Warkah di {email} jika perlu.", { email: BUSINESS.email })) : null,
      err, h("div", { class: "actions" }, h("button", { type: "button", class: "btn light", onclick: close }, t("Batal")), remove));
  });
  const tile = (c) => {
    const d = designFor(designs, c.theme);
    const open = `/app/cards/${c.id}`;
    return h("article", { class: "mycard" },
      linkTo(ctx, open, h("span", { class: "mycard-art", style: `--tone:${toneOf(d)}` }, c.product === "video" ? filmArtwork(d, { lazy: true }) : c.product && c.product !== "digital" ? printArtwork(d, true) : d ? artImage(d, { alt: "" }) : h("span", { class: "quiet" }, t("Tiada rekaan")), statusBadge(c.orderStatus || c.status))),
      h("div", { class: "mycard-body" },
        h("h2", {}, linkTo(ctx, open, c.names || t("Kad tanpa nama"))),
        h("p", { class: "quiet" }, [d ? d.name : t("Rekaan belum dipilih"), c.product && c.product !== "digital" ? productLabel(c.product) : `/${c.slug}`].join(" · ")),
        h("div", { class: "meter", role: "img", "aria-label": t("{done} daripada {total} siap", c.completeness) }, h("i", { style: `width:${percent(c)}%` })),
        h("p", { class: "small" }, (c.product && c.product !== "digital" ? c.printReady : c.ready) ? t("Semua maklumat wajib lengkap") : t("{done} daripada {total} siap", c.completeness)),
        // a paid PDF, video or print run still being made: how long it takes
        c.orderStatus === "in_progress" && c.product && c.product !== "digital" ? h("p", { class: "small" }, deliveryShort(c.product)) : null,
        h("div", { class: "actions" },
          h("button", { type: "button", class: "btn primary slim", onclick: () => go(open) }, t("Urus kad")),
          h("button", { type: "button", class: "btn light slim", onclick: () => go(`${open}/pasangan`) }, t("Edit maklumat")),
          h("button", { type: "button", class: "linkbtn bad", onclick: () => askDelete(c) }, t("Padam kad")))));
  };
  show(page(
    header(t("Kad saya"), null, cards.length && !full ? h("button", { class: "btn primary", onclick: () => go("/app/cards/new") }, icon("plus"), t("Kad baharu")) : null, t("{n} daripada {max} kad", { n: cards.length, max: CARD_LIMIT })),
    full && h("p", { class: "quiet" }, t("Had 5 kad telah dicapai. Padam satu kad untuk membuat kad baharu.")),
    cards.length
      ? h("div", { class: "mycards" }, ...cards.map(tile),
          !full && h("button", { type: "button", class: "mycard-new", onclick: () => go("/app/cards/new") }, icon("plus"), h("strong", {}, t("Cipta kad baharu"))))
      : h("div", { class: "empty big" },
          h("img", { src: "/brand/seal.webp", alt: "", width: 64, height: 64 }),
          h("h2", {}, t("Cipta kad jemputan pertama anda")),
          h("p", {}, t("Pilih rekaan daripada koleksi, isi maklumat majlis dan lihat pratonton kad anda sendiri sebelum diterbitkan.")),
          h("div", { class: "actions centered" }, h("button", { class: "btn primary", onclick: () => go("/app/cards/new") }, t("Pilih rekaan"))))));
}

/* ---------- a new card: choose a design, then confirm the product and its options ---------- */

async function newCard(ctx) {
  const { api, show, page, header, waiting, go } = ctx;
  show(waiting(t("Kad baharu")));
  let catalogue, designs;
  try {
    if ((await api.listCards()).length >= CARD_LIMIT) return go("/app/cards");
    [catalogue, designs] = await Promise.all([api.loadCatalogue(), loadDesigns()]);
  } catch (e) { return failed(ctx, e, () => newCard(ctx), t("Kad baharu")); }
  const back = backTo(ctx, "/app/cards", t("Kad saya"));

  const q = new URLSearchParams(location.search);
  const known = new Set(designs.map((d) => d.theme));
  const theme = known.has(q.get("theme")) ? q.get("theme") : "";
  const setQuery = (next) => { const u = new URLSearchParams(location.search); for (const [k, v] of Object.entries(next)) { if (v) u.set(k, v); else u.delete(k); } history.replaceState({}, "", `/app/cards/new${u.size ? `?${u}` : ""}`); };

  if (!theme) {
    // Step 1: the catalogue, inside the account. Choosing goes through the same detail as the public site.
    const chosen = q.get("product");
    const pick = (d) => {
      if (chosen === "print" || chosen === "pdf" || chosen === "video") { setQuery({ theme: d.theme }); return newCard(ctx); }
      return openDesign(d, { onUse: (x, product) => { setQuery({ theme: x.theme, product }); newCard(ctx); } });
    };
    show(page(header(t("Pilih rekaan"), back, null, t("Kad baharu · Langkah 1 daripada 2")), pickerGrid({ designs, onOpen: pick })));
    return;
  }

  // Step 2: confirm. Nothing is created until "Cipta draf".
  const d = designFor(designs, theme);
  let tier = catalogue.tiers.some((x) => x.id === q.get("tier")) ? q.get("tier") : "full";
  let product = ["digital", "pdf", "print", "video"].includes(q.get("product")) ? q.get("product") : "digital";
  const quantity = packPicker(Number(q.get("quantity")), (n) => setQuery({ quantity: n }));
  const artwork = h("div", { class: "confirm-art", style: `--tone:${toneOf(d)}` });
  const radios = (name, options, value, onPick) => {
    const group = h("div", { class: "choice-row", role: "radiogroup", "aria-label": name });
    const draw = (v) => group.replaceChildren(...options.map((o) => h("button", { type: "button", role: "radio", class: "choice", "aria-checked": String(o.id === v), onclick: () => { draw(o.id); onPick(o.id); } },
      h("span", { class: "choice-mark", "aria-hidden": "true" }), h("span", { class: "choice-text" }, h("strong", {}, ...[].concat(o.label)), o.sub ? h("span", { class: "quiet" }, o.sub) : null, o.time ? h("span", { class: "small" }, o.time) : null))));
    draw(value);
    return group;
  };
  const err = h("div", { class: "notice error", role: "alert", hidden: true });
  const create = h("button", { type: "button", class: "btn primary" }, t("Cipta draf"), icon("arrow"));
  let creating = false;
  create.addEventListener("click", async () => {
    if (creating) return;                    // one create per press: a double tap or a slow network never makes two cards
    creating = true; create.disabled = true; create.setAttribute("aria-busy", "true"); err.hidden = true;
    try {
      const made = await api.createCard({ theme, product, ...(supportsCeremony(theme) ? {lang:printProduct(product)?"ms":getLang()} : {}), ...(product === "digital" ? { tier } : {}) });
      if (product === "print") rememberQuantity(made.card.id, quantity.value);
      history.replaceState({}, "", `/app/cards/${made.card.id}`);   // back from the editor lands on the card, never on "create" again
      go(`/app/cards/${made.card.id}/pasangan`);
    } catch (e) {
      creating = false; create.disabled = false; create.removeAttribute("aria-busy");
      if (isSignedOut(e)) return ctx.signIn();
      err.replaceChildren(icon("alert"), h("span", { class: "msg" }, h("strong", {}, cardErrorMessage(e))));
      err.hidden = false;
    }
  });
  const tierOptions = catalogue.tiers.map((x) => ({ id: x.id, label: `${t(x.label)} · RM${x.priceRM}`, sub: x.note && t(x.note) }));
  const { PRODUCT_CHOICES, priceTag } = await import("./landing.js");
  const productOptions = PRODUCT_CHOICES().map((p) => ({ id: p.id, label: [p.title, " · ", ...priceTag(p)], sub: p.sub, time: p.time }));
  const tierBox = h("fieldset", { class: "group", hidden: product !== "digital" }, h("legend", {}, t("Pakej")), radios(t("Pakej"), tierOptions, tier, (v) => { tier = v; setQuery({ tier: v }); }),
    h("p", { class: "quiet" }, t("Bayar bila kad anda sudah siap. Anda boleh membina dan melihat pratonton dahulu.")));
  const paintProduct = () => {
    quantity.node.hidden = product !== "print";
    artwork.replaceChildren(product === "digital" ? artImage(d, { alt: d.name, lazy: false }) : product === "video" ? filmArtwork(d, { hd: true }) : printArtwork(d));
    tierBox.hidden = product !== "digital";
  };
  paintProduct();
  show(page(header(t("Sahkan pilihan anda"), back, null, t("Kad baharu · Langkah 2 daripada 2")),
    h("div", { class: "confirm-new" },
      artwork,
      h("div", { class: "confirm-form" },
        h("p", { class: "overline" }, designLine(d)),
        h("h2", {}, d.name),
        d.description ? h("p", { class: "quiet" }, d.description) : null,
        h("button", { type: "button", class: "linkbtn", onclick: () => { setQuery({ theme: "" }); newCard(ctx); } }, t("Tukar rekaan")),
        h("fieldset", { class: "group" }, h("legend", {}, t("Produk")), radios(t("Produk"), productOptions, product, (v) => { product = v; setQuery({ product: v }); paintProduct(); })),
        quantity.node, tierBox,
        err,
        h("div", { class: "actions" }, create, h("button", { type: "button", class: "btn light", onclick: () => go("/app/koleksi") }, t("Lihat koleksi")))))));
}

/** Search, family chips, a count and the tiles: the catalogue inside the account. */
function pickerGrid({ designs, onOpen }) {
  let query = "", family = "";
  const input = h("input", { type: "search", placeholder: t("Cari nama atau kod rekaan"), "aria-label": t("Cari nama atau kod rekaan") });
  const chips = h("div", { class: "chips", role: "group", "aria-label": t("Keluarga reka bentuk") });
  const count = h("p", { class: "result-count", role: "status", "aria-live": "polite" });
  const grid = h("div", { class: "grid" });
  const drawChips = () => chips.replaceChildren(...[["", t("Semua rekaan")], ...Object.entries(FAMILIES).map(([k, f]) => [k, f.name])].map(([k, name]) =>
    h("button", { type: "button", class: "chip", "aria-pressed": String(family === k), onclick: () => { family = k; drawChips(); render(); } }, name)));
  const render = () => {
    releaseTiles(grid);
    const list = designs.filter((d) => matches(d, query, family));
    count.textContent = list.length ? t("{n} reka bentuk", { n: list.length }) : t("Tiada rekaan sepadan.");
    grid.replaceChildren(...(list.length ? list.map((d, i) => designTile(d, { onOpen, eager: i < 3 })) : [h("div", { class: "empty" }, h("strong", {}, t("Tiada rekaan sepadan dengan carian anda.")), h("button", { type: "button", class: "btn light slim", onclick: () => { query = ""; family = ""; input.value = ""; drawChips(); render(); } }, t("Kosongkan carian")))]));
  };
  input.addEventListener("input", () => { query = input.value; render(); });
  drawChips(); render();
  return h("section", { class: "catalog in-app" }, h("label", { class: "search" }, icon("search"), input), chips, count, grid);
}

/* ---------- one card: the four things an owner does ---------- */

async function cardOverview(ctx, id) {
  const { api, show, page, header, waiting, go } = ctx;
  show(waiting(t("Kad saya")));
  let loaded, designs, pub = null;
  try { [loaded, designs] = await Promise.all([api.getCard(id), loadDesigns()]); } catch (e) { return failed(ctx, e, () => cardOverview(ctx, id)); }
  try { pub = await api.getCardPublish(id); } catch (e) { if (isSignedOut(e)) return ctx.signIn(); }
  const { card, draft, status } = loaded;
  const d = designFor(designs, draft.theme);
  const eff = effectiveFeatures(draft, card.tier, card.addons);
  const state = publishPanelState(pub);
  const live = card.status === "live" && pub?.url;
  const printed = (card.product || "digital") !== "digital";
  const firstMissing = Object.entries(stepStats(status)).find(([sid, s]) => (!printed || ["pasangan", "majlis"].includes(sid)) && (s.missing || s.problems))?.[0] || "pasangan";
  const linkState = live ? (state === "changed" ? t("Diterbitkan · ada perubahan belum diterbitkan") : t("Diterbitkan")) : status.ready ? t("Sedia untuk pratonton") : t("Lengkapkan maklumat dahulu");

  const task = ({ ic, title, body, path, href, locked = "", extra = null }) => {
    const inner = [h("span", { class: "task-ico" }, icon(ic)), h("span", { class: "task-copy" }, h("strong", {}, title), h("span", { class: "quiet" }, body), locked ? h("span", { class: "small warn" }, locked) : null), icon(href ? "share" : "arrow")];
    const el = href ? h("a", { class: "task", href, target: "_blank", rel: "noopener noreferrer" }, ...inner) : linkTo(ctx, path, ...inner);
    if (!href) el.className = "task";
    return extra ? h("div", { class: "task-wrap" }, el, extra) : el;
  };
  const tasks = printed ? [
    task({ ic: "edit", title: t("Edit maklumat"), body: card.printReady ? t("Nama dan butiran majlis lengkap.") : t("Seterusnya: {step}.", { step: t(stepTitle(firstMissing)) }), path: `/app/cards/${id}/${card.printReady ? "pasangan" : firstMissing}` }),
    card.orderStatus ? null : task({ ic: "check", title: t("Semak & bayar"), body: card.product === "pdf" ? t("Isi nombor WhatsApp untuk menerima PDF A6.") : card.product === "video" ? t("Isi nombor WhatsApp untuk menerima draf video.") : t("Pilih bilangan kad A6 dan isi alamat penghantaran."), path: `/app/cards/${id}/bayar` })
  ] : [
    task({ ic: "edit", title: t("Edit maklumat"), body: status.ready ? t("Semua maklumat wajib lengkap.") : t("{done} daripada {total} siap. Seterusnya: {step}.", { ...status.completeness, step: t(stepTitle(firstMissing)) }), path: `/app/cards/${id}/${status.ready ? "pasangan" : firstMissing}` }),
    task({ ic: "link", title: t("Pautan kad"), body: live ? pub.url.replace(/^https?:\/\//, "") : linkState, path: `/app/cards/${id}/terbit` }),
    live
      ? task({ ic: "wish", title: t("Ucapan & RSVP"), body: t("Papan RSVP dalam rekaan kad anda. Hanya untuk anda."), href: new URL("admin/", pub.url).href,
          extra: linkTo(ctx, `/app/cards/${id}/guests`, t("Urus ucapan dan muat turun dalam akaun"), icon("arrow")) })
      : task({ ic: "wish", title: t("Ucapan & RSVP"), body: t("Jawapan tetamu muncul di sini selepas kad diterbitkan."), path: `/app/cards/${id}/guests` }),
    eff.gifts ? task({ ic: "heart", title: t("Hadiah"), body: (draft.gifts?.items?.length ? t("{n} hadiah dalam senarai", { n: draft.gifts.items.length }) : t("Senarai masih kosong. Tambah hadiah pertama.")), path: `/app/cards/${id}/hadiah` }) : null
  ].filter(Boolean);

  show(page(header(card.names || t("Kad tanpa nama"), backTo(ctx, "/app/cards", t("Kad saya")), statusBadge(card.orderStatus || card.status), d ? designLine(d) + ` · ${d.name}` : ""),
    h("div", { class: "overview" },
      h("div", { class: "overview-art" },
        h("div", { class: "stage-art", style: `--tone:${toneOf(d)}` }, card.product === "video" ? filmArtwork(d, { hd: true }) : printed ? printArtwork(d) : d ? artImage(d, { alt: t("Rekaan {name}", { name: d.name }), lazy: false }) : null),
        h("div", { class: "actions" },
          h("button", { type: "button", class: "btn light slim", onclick: () => go(`/app/cards/${id}/${printed ? "pasangan" : "gaya"}`) }, t("Tukar rekaan")),
          live ? h("a", { class: "btn light slim", href: pub.url, target: "_blank", rel: "noopener noreferrer" }, t("Buka kad")) : null)),
      h("div", { class: "overview-main" },
        printed
          ? card.orderStatus ? null : h("div", { class: "progress-card" },
              h("div", { class: "progress-top" }, h("strong", {}, card.printReady ? t("Maklumat untuk dicetak lengkap") : t("Maklumat belum lengkap"))),
              h("p", { class: "quiet" }, card.printReady ? t("Semak kad anda, kemudian tempah di bawah.") : t("Lengkapkan nama dan butiran majlis.")))
          : h("div", { class: "progress-card" },
              h("div", { class: "progress-top" }, h("strong", {}, status.ready ? t("Maklumat lengkap") : t("Maklumat belum lengkap")), h("span", { class: "num" }, `${percent(card)}%`)),
              h("div", { class: "meter" }, h("i", { style: `width:${percent(card)}%` })),
              h("p", { class: "quiet" }, progressText(status))),
        h("nav", { class: "tasks", "aria-label": t("Urus kad") }, ...tasks),
        printed ? orderPanel({ api, card, ready: !!card.printReady, product: card.product }) : pdfPanel({ api, card, ready: !!card.printReady }),
        card.removesAt ? h("p", { class: "small quiet" }, removalText(card, getLang())) : null,
        h("p", { class: "quiet" }, printed ? productLabel(card.product) : t("Pakej {tier} · Alamat /{slug}", { tier: t(card.tier === "custom" ? "Reka Khas" : (card.tier === "full" ? "Premium" : "Asas")), slug: card.slug }))))));
}
// The print brief uses only copy that can appear on the artwork.
function editorSteps(all, printed, features) {
  const fields = new Map(all.flatMap((s) => s.fields).map((f) => [f.path, f]));
  const pick = (...keys) => keys.map((key) => fields.get(key));
  const names = all.find((s) => s.id === "pasangan").fields.map((f) => {
    if (f.path === "couple.hashtag") return { ...f, label: "Hashtag / Quotation (Pilihan)" };
    if (f.path === "host.parents") return { ...f, help: "Pilihan. Nama yang akan tertera pada bahagian jemputan." };
    if (printed && f.path === "couple.first") return { ...f, help: "Pilih nama yang ingin dicetak dahulu." };
    if (printed && f.path.endsWith(".short")) return { ...f, help: "Nama pada muka depan kad." };
    return f;
  });
  if (printed) return [
    { id: "pasangan", title: "Rekaan & nama", fields: [fields.get("theme"), ...names] },
    { id: "majlis", title: "Butiran majlis", fields: [
      ...pick("date.start", "venue.name"), { path: "venue.address", kind: "longtext", label: "Alamat tempat (pilihan)" },
      { ...fields.get("contacts"), help: "Pilihan. Untuk tetamu pada kad. Nombor WhatsApp bagi semakan draf diisi semasa pesanan." }] },
    { id: "bayar", title: "Semak & bayar", fields: [] }
  ];
  return all.filter((s) => s.id !== "gambar" || features.gallery).map((s) => {
    if (s.id === "pasangan") return { ...s, fields: names };
    if (s.id === "gambar") return { ...s, title: "Galeri", fields: pick("gallery") };
    if (s.id === "gaya") {
      const style = s.fields.flatMap((f) => {
        if (f.kind !== "face") return [f];
        const who = f.path.split(".").pop();
        return [f, { path: `couple.${who}.parentsHtml`, kind: "parents", feature: "mempelai", required: true,
          label: who === "groom" ? "Ibu bapa pengantin lelaki" : "Ibu bapa pengantin perempuan" }];
      });
      return { ...s, fields: [...style, fields.get("portraits")] };
    }
    return { ...s, fields: s.fields.filter((f) => f.path !== "date.end") };
  });
}
const STEP_TITLES = { pasangan: "Pasangan", majlis: "Majlis", gaya: "Gaya", gambar: "Galeri", tambahan: "Bahagian Kad", terbit: "Pautan kad" };
const stepTitle = (sid) => STEP_TITLES[sid] || sid;

/* ---------- Hadiah: the list the guests see, and who picked what ---------- */

async function giftsView(ctx, id) {
  const { api, show, page, header, waiting, go } = ctx;
  show(waiting(t("Hadiah")));
  let loaded, guests = null;
  try { loaded = await api.getCard(id); } catch (e) { return failed(ctx, e, () => giftsView(ctx, id), t("Hadiah")); }
  try { guests = await api.getGuests(id); } catch (e) { if (isSignedOut(e)) return ctx.signIn(); }
  const { card, draft, assets } = loaded;
  const back = backTo(ctx, `/app/cards/${id}`, card.names || t("Kad saya"));
  const eff = effectiveFeatures(draft, card.tier, card.addons);
  const edit = () => go(`/app/cards/${id}/tambahan#hadiah`);
  if (!eff.gifts) {
    show(page(header(t("Hadiah"), back),
      h("div", { class: "empty big" }, h("h2", {}, t("Senarai hadiah tidak dihidupkan")), h("p", {}, t("Hidupkan Senarai hadiah di Bahagian Kad untuk membenarkan tetamu memilih hadiah. Rekod yang lama disimpan.")),
        h("div", { class: "actions centered" }, h("button", { class: "btn primary", onclick: () => go(`/app/cards/${id}/tambahan`) }, t("Buka Bahagian Kad"))))));
    return;
  }
  const items = Array.isArray(draft.gifts?.items) ? draft.gifts.items : [];
  const published = new Map((guests?.gifts || []).map((g) => [g.giftId, g]));
  const limit = Number(draft.gifts?.groupMinPrice) || 500;
  const priceOf = (p) => Number.parseFloat(String(p ?? "").replace(/[^\d.]/g, ""));
  const photo = (g) => { const a = assets.find((x) => x.path === `gifts/${g.id}.webp`); return a ? h("img", { src: versionedUrl(api.cardFileUrl(id, a.path), a), alt: "" }) : h("span", { class: "gift-blank" }, icon("photo")); };
  const claimText = (g) => {
    const p = published.get(g.id);
    if (card.status !== "live" || !p) return h("span", { class: "badge" }, t("Belum diterbitkan"));
    if (!p.claims.length) return h("span", { class: "badge" }, t("Belum dipilih"));
    return h("span", { class: "badge ok" }, p.claims.some((k) => k.shared) ? t("Dikongsi oleh {names}", { names: p.claims.map((k) => k.name).join(", ") }) : t("Dipilih oleh {name}", { name: p.claims[0].name }));
  };
  const rows = items.map((g) => h("article", { class: "gift" }, photo(g),
    h("div", { class: "gift-copy" },
      h("h3", {}, g.name || t("Hadiah tanpa nama")),
      h("p", { class: "quiet" }, [g.price ? `${t("Anggaran")} ${/^\s*rm/i.test(g.price) ? g.price : `RM${g.price}`}` : "", priceOf(g.price) > limit ? t("Boleh dikongsi") : t("Seorang pemberi")].filter(Boolean).join(" · ")),
      g.note ? h("p", { class: "small" }, g.note) : null,
      webLink(g.url) ? h("a", { class: "small", href: webLink(g.url), target: "_blank", rel: "noopener noreferrer" }, t("Pautan kedai"), icon("share")) : null,
      claimText(g)),
    h("button", { type: "button", class: "btn light slim", onclick: edit, "aria-label": t("Edit {name}", { name: g.name || t("hadiah") }) }, t("Edit"))));
  // claims on items that were in the published card but are no longer in the draft
  const gone = (guests?.gifts || []).filter((g) => !items.some((x) => x.id === g.giftId) && g.claims.length);
  const changed = card.status === "live" && (items.length !== (guests?.gifts || []).length || items.some((g) => !published.has(g.id)));
  show(page(header(t("Senarai hadiah"), back, h("button", { class: "btn primary", onclick: edit, disabled: items.length >= 20 }, icon("plus"), t("Tambah hadiah")), card.names),
    h("p", { class: "lede" }, t("Tetamu boleh memilih hadiah daripada senarai anda. Hadiah melebihi RM{n} boleh dikongsi oleh beberapa tetamu.", { n: limit })),
    changed ? h("div", { class: "notice warning", role: "status" }, icon("alert"), h("span", { class: "msg" }, h("strong", {}, t("Tetamu masih melihat versi diterbitkan")), h("span", {}, t("Perubahan pada senarai hanya sampai kepada tetamu selepas anda menerbitkan semula.")), linkTo(ctx, `/app/cards/${id}/terbit`, t("Pergi ke Pautan kad")))) : null,
    items.length ? h("div", { class: "gift-list" }, ...rows)
      : h("div", { class: "empty big" }, h("h2", {}, t("Senarai hadiah anda masih kosong")), h("p", {}, t("Tambah nama, anggaran harga, pautan kedai dan gambar persegi untuk setiap hadiah.")), h("div", { class: "actions centered" }, h("button", { class: "btn primary", onclick: edit }, icon("plus"), t("Tambah hadiah")))),
    gone.length ? h("section", { class: "group" }, h("h2", { class: "sec" }, t("Versi diterbitkan")), h("ul", { class: "plain" }, ...gone.map((g) => h("li", {}, h("strong", {}, g.title), " · ", g.claims.map((k) => k.name).join(", "))))) : null,
    h("p", { class: "quiet" }, t("Pilihan tetamu dibaca daripada kad yang diterbitkan. Alamat penghantaran dan status penghantaran tidak dikumpul."))));
}

/* ---------- the editor ---------- */

async function cardEditor(ctx, id, stepId) {
  const { api, show, page, waiting, go } = ctx;
  show(waiting(t("Kad saya")));
  let catalogue, loaded, designs, instant;
  try { [catalogue, loaded, designs, instant] = await Promise.all([api.loadCatalogue(), api.getCard(id), loadDesigns(), instantPreviews()]); } catch (e) { return failed(ctx, e, () => cardEditor(ctx, id, stepId)); }

  const model = { card: loaded.card, draft: loaded.draft, status: loaded.status, assets: loaded.assets, allowed: loaded.allowed, version: loaded.card.version };
  const product = model.card.product || "digital";
  const printed = product !== "digital";
  const coverField = catalogue.steps.flatMap((s) => s.fields).find((f) => f.path === "meta.ogImage");
  const lastStep = printed ? "bayar" : "terbit";
  const themeEntry = () => catalogue.themes.find((x) => x.key === model.draft.theme);
  const features = () => effectiveFeatures(model.draft, model.card.tier, model.card.addons);   // worked out here, so a switch shows or hides its fields at once
  let steps = editorSteps(catalogue.steps, printed, features());
  function syncSteps() {
    steps = editorSteps(catalogue.steps, printed, features());
    step = steps.find((s) => s.id === step.id) || steps[0];
    paintChrome();
  }
  let step = steps.find((s) => s.id === stepId) || steps.find((s) => stepStats(model.status)[s.id]?.missing) || steps[0];
  if (stepId === "terbit" && printed) step = steps.find((s) => s.id === "bayar");

  // ----- saving
  const pill = h("span", { class: "savepill", role: "status", "aria-live": "polite" });
  const design = () => designFor(designs, model.draft.theme);
  const showState = ({ state, lastSavedAt, error }) => {
    const retry = h("button", { type: "button", class: "linkbtn", onclick: () => saver.retry() }, t("Cuba lagi"));
    const text = { idle: [savedText(lastSavedAt)], dirty: [t("Perubahan belum disimpan…")], saving: [t("Menyimpan…")], saved: [savedText(lastSavedAt) || t("Disimpan")], retrying: [t("Tiada sambungan. Mencuba semula…")],
      error: [t("Tidak dapat menyimpan. "), retry], refused: [cardErrorMessage(error)], conflict: [t("Kad ini diubah di tempat lain. "), h("button", { type: "button", class: "linkbtn", onclick: () => reload() }, t("Muat semula"))] }[state] || [""];
    pill.className = `savepill ${state}`;
    pill.replaceChildren(h("i", { class: "dot", "aria-hidden": "true" }), ...text);
    if (state === "refused") { toast(cardErrorMessage(error), "alert"); void reload(); }
  };
  const saver = createAutosaver({
    save: (patch, version) => api.saveCard(id, version, patch),
    getVersion: () => model.version,
    onSaved: (r) => { model.version = r.version; model.status = r.status; model.card = r.card; paintChrome(); showProblems(); },
    onStale: (body) => { if (body?.card) { model.version = body.card.version; model.draft = mergePatch(body.draft, saver.pending ?? {}); } },
    onState: showState
  });
  window.addEventListener("beforeunload", function guard(e) { if (!view.isConnected) return window.removeEventListener("beforeunload", guard); if (saver.dirty) { e.preventDefault(); e.returnValue = ""; } });

  let lastChanged = "";   // the field edited last: the live preview scrolls to its section
  const commit = (patch) => {
    if (!patch || isNoop(model.draft, patch)) return;
    model.draft = mergePatch(model.draft, patch);
    lastChanged = leafPath(patch);
    saver.change(patch);
    preview.update(previewState());
    if (sheetPreview) sheetPreview.update(previewState());
  };
  const changeField = (field) => (value) => commit(writeValue(model.draft, field, value));

  async function reload() {
    try {
      const fresh = await api.getCard(id);
      Object.assign(model, { card: fresh.card, draft: fresh.draft, status: fresh.status, assets: fresh.assets, allowed: fresh.allowed, version: fresh.card.version });
      syncSteps(); drawStep(); preview.update(previewState()); sheetPreview?.update(previewState());
    } catch (e) { if (isSignedOut(e)) ctx.signIn(); else toast(cardErrorMessage(e), "alert"); }
  }

  // The website preview follows edits. The print proof is prepared separately by Warkah.
  const leafPath = (patch, base = "") => {
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) return base;
    const [k] = Object.keys(patch);
    return k === undefined ? base : leafPath(patch[k], base ? `${base}.${k}` : k);
  };
  const photoUrl = (asset) => asset ? versionedUrl(api.cardFileUrl(id, asset.path), asset) : "";
  const previewState = () => ({
    portraits: Object.fromEntries(["groom", "bride"].map((who) => [who, photoUrl(model.assets.find((a) => a.path.startsWith(`portrait/${who}.`)))])),
    gallery: (model.draft.gallery || []).map((g) => ({
      src: photoUrl(model.assets.find((a) => a.path === g.src)), width: g.width, height: g.height, alt: g.alt || ""
    })).filter((g) => g.src),
    theme: model.draft.theme, lang: model.draft.lang || model.card.lang, palette: null, groom: model.draft.couple?.model?.groom, bride: model.draft.couple?.model?.bride,
    draft: model.draft, features: features(), song: !!model.assets.find((a) => a.kind === "music"), changedPath: lastChanged });
  function previewFrame({ always = false } = {}) {
    if (printed) {
      const node = h("div", { class: "sample" });
      let current;
      return { node, update(s) {
        const d = designFor(designs, s.theme);
        if (current === d) return;
        current = d;
        const film = product === "video" && d?.film;
        node.replaceChildren(h("div", { class: "sample-stage" }, film ? filmArtwork(d, { hd: true }) : d?.poster ? h("a", { href: d.poster, target: "_blank", rel: "noopener", title: t("Poster penuh") }, printArtwork(d)) : printArtwork(d)),
          h("div", { class: "sample-copy" }, h("div", { class: "poster-title" }, h("strong", {}, d?.name || t("Contoh rekaan")),
            film ? null : d?.poster ? h("a", { href: d.poster, target: "_blank", rel: "noopener", class: "linkbtn" }, t("Poster penuh"), icon("share")) : null),
            h("p", { class: "quiet" }, product === "video" ? t("Video gerak mengikut rekaan ini, dengan butiran anda. Warkah akan menghubungi anda melalui WhatsApp untuk pilihan lagu dan draf video.") : t("Contoh depan dan belakang A6. Warkah akan susun butiran anda pada draf PDF."))));
      } };
    }
    const live = liveCard();
    const inDesign = designLive(instant);
    const stage = h("div", { class: "sample-stage" });
    const caption = h("div", { class: "sample-copy" });
    const node = h("div", { class: "sample" }, stage, caption);
    let key = "";
    const api_ = {
      node,
      update(s) {
        const d = designFor(designs, s.theme);
        if (!always && !matchMedia("(min-width: 900px)").matches) return;   // the side panel is hidden on a phone: nothing to draw
        // the chosen design itself, with the customer's details written in as they type; the drawn card only for a design without a sample site
        const own = s.theme && inDesign.has(s.theme, s.lang);
        const next = own ? "live-design" : "live-drawn";
        if (key !== next) {
          key = next;
          stage.replaceChildren(h("span", { class: "badge ink" }, own ? t("Langsung · {name}", { name: d ? d.name : "" }) : t("Pratonton langsung")), h("div", { class: "cd-phone" }, own ? inDesign.node : live.node));
          caption.replaceChildren(h("p", { class: "small" }, own
            ? t("Rekaan {name} dengan maklumat anda: setiap perubahan dipaparkan serta-merta. Potret dan galeri menggunakan gambar yang anda muat naik.", { name: d ? d.name : "" })
            : t("Setiap perubahan dipaparkan serta-merta. Rupa penuh rekaan {name} dalam pratonton peribadi di langkah Pautan kad.", { name: d ? d.name : "" })));
        }
        if (own) inDesign.update(s); else live.update({ ...s, design: d ? { tone: toneOf(d) } : null });
      }
    };
    return api_;
  }
  const preview = previewFrame();
  matchMedia("(min-width: 900px)").addEventListener?.("change", () => preview.update(previewState()));
  let sheetPreview = null;
  // Every design keeps its own colours (there is no colour choice): a draft that still carries one from before is put back.
  if (model.draft.palette) commit({ palette: null });

  // ----- the page
  const view = h("div", { class: "cd cdx editor" });
  const tabs = h("nav", { class: "steps-nav", "aria-label": t("Langkah") });
  const form = h("section", { class: "cd-form", "aria-live": "off" });
  const progress = h("span", { class: "progress" });
  const prev = h("button", { type: "button", class: "btn light slim", onclick: () => move(-1) }, icon("back"), t("Sebelumnya"));
  const next = h("button", { type: "button", class: "btn primary slim", onclick: () => move(1) }, t("Seterusnya"), icon("forward"));
  const showPreview = h("button", { type: "button", class: "btn light slim show-sample", onclick: () => { openSheet((close) => { sheetPreview = previewFrame({ always: true }); sheetPreview.update(previewState()); const wrap = h("div", { class: "cd-sheet cdx" }, h("div", { class: "sheet-head" }, h("strong", {}, t("Kad contoh")), h("button", { class: "iconbtn", "aria-label": t("Tutup"), onclick: () => { sheetPreview = null; close(); } }, icon("close"))), sheetPreview.node); return wrap; }); } }, icon("eye"), t("Contoh"));
  const title = h("h1", { tabindex: "-1" });
  const overline = h("p", { class: "overline" });
  const review = h("button", { type: "button", class: "btn primary slim", onclick: () => goStep(lastStep) }, printed ? t("Semak & bayar") : t("Semak kad"));

  function paintChrome() {
    const stats = stepStats(model.status);
    tabs.replaceChildren(...steps.map((s, i) => {
      const st = stats[s.id], n = (st?.missing ?? 0) + (st?.problems ?? 0);
      const done = s.id !== "terbit" && s.id !== "bayar" && !n;
      return h("button", { type: "button", class: `step${s.id === step.id ? " on" : ""}${done ? " done" : ""}`, "aria-current": s.id === step.id ? "step" : undefined, onclick: () => goStep(s.id) },
        h("span", { class: "no", "aria-hidden": "true" }, done && s.id !== step.id ? icon("check") : String(i + 1)), h("span", { class: "tt" }, t(s.id === "terbit" ? "Pautan kad" : s.title)),
        n && s.id !== "terbit" && s.id !== "bayar" ? h("span", { class: "count", title: t("{n} belum lengkap", { n }) }, h("span", { class: "visually-hidden" }, t("belum lengkap:")), String(n)) : null);
    }));
    // a printed product counts only what is printed (Pasangan, Majlis)
    progress.textContent = progressText(printed ? { ...model.status, ready: !!model.card.printReady } : model.status);
    progress.classList.toggle("done", printed ? !!model.card.printReady : !!model.status?.ready);
    title.textContent = model.card.names || t("Kad baharu");
    const d = design();
    overline.textContent = [d ? d.name : t("Rekaan belum dipilih"), STATUS_LABEL[model.card.orderStatus || model.card.status] ? t(STATUS_LABEL[model.card.orderStatus || model.card.status]) : ""].filter(Boolean).join(" · ");
    review.hidden = step.id === lastStep;
    const i = steps.findIndex((s) => s.id === step.id);
    prev.disabled = i <= 0;
    next.textContent = i >= steps.length - 1 ? t("Selesai") : t("Seterusnya");
    next.hidden = i >= steps.length - 1;
  }

  async function goStep(stepIdNext) {
    const state = await saver.flush();
    if (["error", "retrying", "conflict"].includes(state)) { toast(t("Perubahan anda belum disimpan. Semak sambungan, kemudian cuba lagi."), "alert"); return; }
    lastChanged = "";
    step = steps.find((s) => s.id === stepIdNext) || steps[0];
    history.pushState({}, "", `/app/cards/${id}/${step.id}`);
    paintChrome(); drawStep(); preview.update(previewState()); window.scrollTo(0, 0);
    form.querySelector("h2")?.focus({ preventScroll: true });
  }
  const move = (d) => { const i = steps.findIndex((s) => s.id === step.id) + d; if (steps[i]) void goStep(steps[i].id); };

  // ----- one step of the form
  const errors = new Map();   // path -> setError
  const showProblems = () => {
    for (const [path, set] of errors) {
      const p = (model.status?.problems ?? []).filter((x) => x.path === path || x.path.startsWith(`${path}.`));
      set(p.map((x) => x.message).join(" "));
    }
  };

  let drawStep = function drawStep() {
    errors.clear();
    if (step.id !== "terbit") stopPolling();
    if (step.id === "terbit") return drawSummary();
    if (step.id === "bayar") return drawOrder();
    const nodes = [];
    let intro = null;
    if (step.id === "tambahan" && justEnabled) {
      const where = steps.find((s) => s.id !== step.id && s.fields.some((f) => f.feature === justEnabled));
      const label = catalogue.features.find((f) => f.key === justEnabled)?.label;
      if (where && label) intro = h("div", { class: "notice info", role: "status" }, icon("check"), h("span", { class: "msg" }, h("strong", {}, t("{name} dihidupkan", { name: t(label) })), h("span", {}, t("Maklumat untuk bahagian ini diisi di langkah {step}.", { step: t(where.title) })), h("button", { type: "button", class: "linkbtn", onclick: () => goStep(where.id) }, t("Pergi ke {step}", { step: t(where.title) }), icon("arrow"))));
    }
    const paper = printProduct(product) && supportsCeremony(model.draft.theme);
    // An e-card on a design with ceremonies starts with its ceremony and calendar fields showing (an older draft had a button for them).
    if (product === "digital" && supportsCeremony(model.draft.theme) && !model.draft.host?.wording) commit({host:{wording:defaultEcard()}});
    const wording = product === "digital" ? resolveWording(model.draft) : null;
    const digital = !!(wording && model.draft.host.wording.calendar);
    const ceremony = paper || digital;
    const olderWording = wording && !digital;
    for (let field of stepFields(step, features())) {
      if ((paper || wording) && field.path === "contacts") field = {...field, flexibleRole:true};
      if (ceremony && field.path === "couple.first") nodes.push(ceremonyFields(model.draft,commit,digital,product));
      if (digital && field.path.endsWith(".parentsHtml")) field={...field,required:false};
      if (ceremony && field.path === "host.parents") {
        nodes.push(hostFields(model.draft,commit,drawStep));
        if(model.draft.host?.inviting && model.draft.host.inviting.mode!=="first") continue;
        const bride = model.draft.couple?.first === "bride";
        field = {...field, parentSettings:digital?"wording":"print", label:bride?"Ibu bapa pengantin perempuan":"Ibu bapa pengantin lelaki"};
      }
      if (olderWording && field.path === "couple.first") {
        field = {...field,help:"",options:field.options.map((option,i)=>({...option,
          label:(getLang()==="en"?"Partner ":"Pengantin ")+(i+1)+(getLang()==="en"?" first":" dahulu")}))};
      }
      if (olderWording && /^couple\.(groom|bride)\.(full|short)$/.test(field.path)) {
        const full=field.path.endsWith(".full"), first=field.path.includes("groom");
        const label=getLang()==="en" ? (full?"Full name ":"Short name ") : (full?"Nama penuh ":"Nama pendek ");
        field={...field,label:label+(first?"1":"2"),help:"",placeholder:first?(full?"Lim Hui Min 林慧敏":"Hui Min"):(full?"Arun Kumar அருண்":"Arun")};
      }
      if (product==="digital" && !digital && field.path==="host.parents" && supportsCeremony(model.draft.theme)) {
        if (olderWording) {
          nodes.push(wordingEditor(() => model.draft, commit, drawStep));
          continue;
        }
        nodes.push(h("button",{type:"button",class:"btn light",onclick:()=>{
          commit({host:{wording:defaultEcard()}});
          drawStep();
        }},getLang()==="en"?"Choose ceremony and calendar":"Pilih majlis dan kalendar"));
      }
      if (olderWording && !wording.religious && ["ayat","doa"].includes(field.feature)) continue;
      const heading = ceremony && field.path === "host.parents" ? null : olderWording && /^couple\.(groom|bride)\.full$/.test(field.path)
        ? (getLang()==="en"?"Partner ":"Pengantin ")+(field.path.includes("groom")?"1":"2")
        : SECTION_HEADINGS[field.path];
      const panel = !printed && ["rsvp.maxGuests", "contacts"].includes(field.path);
      const focusPanel = () => {
        lastChanged = field.path;
        preview.update(previewState());
      };
      if (panel) nodes.push(h("button", { type: "button", class: "sec linkbtn", onclick: () => {
        focusPanel();
        if (!matchMedia("(min-width: 900px)").matches) showPreview.click();
      } }, t(heading), icon("eye")));
      else if (heading && !(printed && field.path === "contacts")) nodes.push(h("h3", { class: "sec", id: field.path === "gifts.items" ? "hadiah" : undefined }, t(heading)));
      const control = control_(panel && field.path === "contacts" ? { ...field, hideLabel: true } : field);
      if (ceremony && field.path === "date.start") {
        const calendar=printCalendar(model.draft,commit,digital,()=>model.draft);
        control.node.firstElementChild.after(calendar);
        control.node.addEventListener("input",()=>calendar.refresh());
      }
      if (ceremony && field.path === "couple.first") control.node.addEventListener("click", () => {
        const parentLabel = form.querySelector(".cd-parents > .lab");
        if (parentLabel) parentLabel.textContent = t(model.draft.couple?.first === "bride" ? "Ibu bapa pengantin perempuan" : "Ibu bapa pengantin lelaki");
      });
      if(control && digital && field.kind==="face" && field.path.endsWith(".groom")) control.node.append(complexionFields(model.draft,commit));
      if(control && digital && field.path==="dressCode.colors") nodes.push(wardrobeFields(model.draft,commit));
      if (control && panel) control.node.addEventListener("focusin", focusPanel);
      if (control) { nodes.push(control.node); if (control.setError) errors.set(field.path, control.setError); }
    }
    const i = steps.findIndex((s) => s.id === step.id);
    form.replaceChildren(...[
      h("div", { class: "step-head" }, h("p", { class: "overline" }, t("Langkah {i} daripada {n}", { i: i + 1, n: steps.length })), h("h2", { tabindex: "-1" }, t(step.title)), paper && step.id === "majlis" ? h("p",{class:"quiet"}, t("Tarikh, masa, tempat dan nombor untuk dihubungi.")) : STEP_INTRO[step.id] ? h("p", { class: "quiet" }, t(STEP_INTRO[step.id])) : null),
      intro, ...nodes].filter(Boolean));
    showProblems();
    if (location.hash === "#hadiah" && step.id === "tambahan") requestAnimationFrame(() => { document.getElementById("hadiah")?.scrollIntoView({ block: "start" }); history.replaceState({}, "", location.pathname); });
  }

  // ----- pictures: shrink in the browser, upload, then show what the server now has
  const media = {
    rule: (kind) => ASSET_RULES.find((r) => r.key === kind),
    asset: (path) => model.assets.find((a) => a.path === path),
    url: (asset) => versionedUrl(api.cardFileUrl(id, asset.path), asset),
    nextGiftId: (rows) => nextGiftId(rows, model.assets.map((a) => a.path)),
    message: (e) => (e instanceof PrepError ? t(prepMessage(e.code)) : cardErrorMessage(e)),
    refresh: () => reload(),
    async upload(kind, file, { slot, square = false, reload: again = true, before } = {}) {
      const prepared = await prepareImage(file, media.rule(kind), { square });
      before?.();
      const state = await saver.flush();
      if (state !== "saved" && state !== "idle") throw Object.assign(new Error("not saved"), { code: "not_saved" });
      await api.uploadCardAsset(id, kind, new File([prepared.blob], prepared.name, { type: prepared.blob.type }), slot);
      lastChanged = kind;
      if (again) await reload();
    },
    async remove(asset) { await saver.flush(); await api.deleteCardAsset(id, asset.id); lastChanged = asset.kind; await reload(); }
  };
  const tierEntry = () => model.card.tier === "custom"
    ? { label: "Reka Khas", features: "all" }
    : catalogue.tiers.find((x) => x.id === model.card.tier);

  function control_(field) {
    if (field.path === "date.start") return eventSchedule(model.draft.date, commit);
    if (field.kind === "toggle") {
      const c = featureToggles({ field, features: catalogue.features.filter((f) => f.offered !== false && !(!model.draft.host?.wording?.calendar && resolveWording(model.draft)?.religious === false && ["ayat","doa"].includes(f.key))), effective: features(), tier: tierEntry(), addons: model.card.addons || [], addonKeys: (catalogue.addons || []).map((a) => a.key), onToggle: (key, on) => { justEnabled = on ? key : null; commit({ features: { [key]: on } }); syncSteps(); drawStep(); } });
      return c;
    }
    if (field.kind === "image") {
      const asset = model.assets.find((a) => a.kind === field.asset);
      const defaultSrc = field.asset === "cover" ? themeCoverUrl(model.draft.theme) : "";
      const hint = defaultSrc && !asset
        ? t("Gambar ini disediakan mengikut rekaan kad anda. Anda boleh muat naik gambar sendiri.")
        : media.rule(field.asset)?.hint;
      return imageBox({ label: field.label, kind: field.asset, hint, asset, defaultSrc, media,
        required: field.asset === "cover" ? !defaultSrc : field.required });
    }
    if (field.kind === "images" && field.path === "portraits") {
      const slotBox = (slot, label) => imageBox({ label, kind: "portrait", slot, asset: model.assets.find((a) => a.path.startsWith(`portrait/${slot}.`)), media });
      const node = h("div", { class: "field cd-portraits" }, h("span", { class: "lab" }, t(field.label)), h("span", { class: "muted cd-hint" }, t(media.rule("portrait")?.hint || "")), h("div", { class: "cd-two" }, slotBox("groom", "Pengantin lelaki").node, slotBox("bride", "Pengantin perempuan").node));
      return { node, setError() {} };
    }
    if (field.kind === "images") return galleryField({ field, draft: () => model.draft, media, commit });
    if (field.path === "gifts.items") return giftsField({ field, draft: () => model.draft, media, commit });
    const value = readValue(model.draft, field);
    if (field.kind === "theme") return designField();
    if (field.kind === "palette") { const c = renderField(field, { value, onInput: (v) => commit({ palette: v === "classic" ? null : v }), theme: themeEntry() }); paletteControl = c; return c; }
    if (field.kind === "model") return renderField(field, { value, onInput: (v) => { commit({ couple: { model: { [field.path.endsWith("groom") ? "groom" : "bride"]: v || null } } }); outfitControls[field.path.endsWith("groom") ? "groom" : "bride"]?.redraw(); }, models: catalogue.models, culture: themeEntry()?.culture });
    if (field.kind === "outfit") {
      const who = field.path.endsWith("groom") ? "groom" : "bride";
      const c = renderField(field, { value, onInput: (v) => commit({ couple: { outfit: { [who]: v || null } } }), colours: catalogue.outfitColours || [], models: catalogue.models, figure: () => model.draft.couple?.model?.[who] || themeEntry()?.defaultModels?.[who] || catalogue.models.find((m) => m.who === who && m.culture === themeEntry()?.culture)?.id || catalogue.models.find((m) => m.who === who)?.id });
      outfitControls[who] = c;
      return c;
    }
    if (field.kind === "face") return renderField(field, { faces: () => ({ groom: model.draft.couple?.face?.groom || "", bride: model.draft.couple?.face?.bride || "" }),
      onPick: (v) => commit({ couple: { face: { groom: v.groom || null, bride: v.bride || null } } }) });
    if (field.path === "ayat.id") return ayatField(field, { value, onInput: (v) => commit({ ayat: { id: v || null, ref: null, arabic: null, malay: null } }) });
    if (field.kind === "venueArt") return renderField(field, { value, onInput: (v) => commit({ venue: { art: v || null } }), guess: () => venueArtFor({ name: model.draft.venue?.name, art: "auto" }) || "rumah" });
    if (field.kind === "song") {
      return renderField(field, { value, onInput: () => {}, song: {
        current: () => model.assets.find((a) => a.kind === "music"),
        upload: async (file) => { await saver.flush(); await api.uploadCardAsset(id, "music", file); await reload(); },
        remove: async (asset) => { await saver.flush(); await api.deleteCardAsset(id, asset.id); await reload(); },
        message: cardErrorMessage
      } });
    }
    return renderField(field, { value, onInput: changeField(field) });
  }
  let paletteControl = null;
  let justEnabled = null;
  const outfitControls = {};
  const paintPalette = () => paletteControl?.redraw?.(model.draft.palette, themeEntry());

  /** Step Gaya: the current design, and the whole catalogue to change it. Changing design clears the colour; every answer stays. */
  function designField() {
    const d = design();
    const choose = (x) => openDesign(x, { useLabel: t("Tukar ke rekaan ini"), note: t("Nama dan butiran majlis dikekalkan."), onUse: (pick) => {
      if ((resolveWording(model.draft) || (printProduct(product) && supportsCeremony(model.draft.theme))) && !supportsCeremony(pick.theme) && !window.confirm(model.card.lang === "en"
        ? "This design uses the original Islamic text. Your wording will only appear on B7, F1 and C6. Continue?"
        : "Rekaan ini menggunakan teks Islamik asal. Pilihan teks anda hanya dipaparkan pada B7, F1 dan C6. Teruskan?")) return;
      const startEcard = product==="digital" && supportsCeremony(pick.theme) && !model.draft.host?.wording && pick.theme !== model.draft.theme;
      commit({ theme: pick.theme, palette: null, ...(startEcard ? {host:{wording:defaultEcard()}} : {}) }); paintPalette(); paintChrome(); preview.update(previewState()); drawStep(); toast(t("Rekaan ditukar ke {name}", { name: pick.name }));
    } });
    const more = h("div", { class: "design-more", hidden: true });
    const toggle = h("button", { type: "button", class: "btn light slim", "aria-expanded": "false", onclick: () => {
      const open = more.hidden;
      more.hidden = !open; toggle.setAttribute("aria-expanded", String(open)); toggle.textContent = open ? t("Tutup koleksi") : t("Tukar rekaan");
      if (open && !more.childElementCount) more.append(pickerGrid({ designs, onOpen: choose }));
    } }, t("Tukar rekaan"));
    const node = h("div", { class: "field design-field" },
      h("div", { class: "design-current" },
        h("div", { class: "design-thumb", style: `--tone:${toneOf(d)}` }, product === "video" ? filmArtwork(d, { lazy: true }) : printed ? printArtwork(d) : d ? artImage(d, { alt: "" }) : null),
        h("div", {}, h("strong", {}, d ? d.name : t("Belum ada rekaan")), d ? h("p", { class: "quiet" }, designLine(d)) : null, themeEntry() && !supportsCeremony(model.draft.theme) ? culturePill(themeEntry().culture) : null, h("div", { class: "actions" }, toggle))),
      more);
    return { node };
  }

  // ----- the last step of a PDF, printed cards or the video: what is still missing for print, then the order and the payment
  function drawOrder() {
    const missing = (model.status?.missing ?? []).filter((m) => ["pasangan", "majlis"].includes(m.step));
    const by = new Map();
    for (const m of missing) { if (!by.has(m.step)) by.set(m.step, []); by.get(m.step).push(m); }
    form.replaceChildren(...[
      h("div", { class: "step-head" }, h("p", { class: "overline" }, t("Langkah {i} daripada {n}", { i: steps.length, n: steps.length })), h("h2", { tabindex: "-1" }, t("Semak & bayar")),
        h("p", { class: "quiet" }, proofNote(product)),
        product === "video" ? null : h("p", {class:"quiet"}, t("Admin Warkah akan menghubungi anda melalui WhatsApp untuk semakan draf."))),
      printSummary(model.draft, { design: design(), edit: goStep, product }),
      ...(model.status.problems || []).map((p) => h("p", { class: "err" }, p.field, " · ", p.message)),
      missing.length
        ? h("section", { class: "group" }, h("h3", { class: "sec" }, t("Yang belum lengkap")), h("div", { class: "todos" }, ...[...by].map(([k, items]) => h("div", { class: "todo" },
            h("div", { class: "todo-head" }, h("strong", {}, t(steps.find((s) => s.id === k)?.title || "")), h("span", { class: "count" }, String(items.length))),
            h("ul", {}, ...items.map((m) => h("li", {}, t(m.label)))), h("button", { type: "button", class: "linkbtn", onclick: () => goStep(k) }, t("Lengkapkan maklumat"), icon("arrow"))))))
        : null,
      orderPanel({ api, card: model.card, ready: !!model.card.printReady, product })].filter(Boolean));
  }

  // ----- the last step, Pautan kad: where the card stands, what is left, its address, the preview and publishing
  function drawSummary() {
    const status = model.status;
    const group = (list, textOf) => {
      const by = new Map();
      for (const item of list) { const k = item.step ?? "terbit"; if (!by.has(k)) by.set(k, []); by.get(k).push(item); }
      return [...by].map(([k, items]) => h("div", { class: "todo" }, h("div", { class: "todo-head" }, h("strong", {}, t(steps.find((s) => s.id === k)?.title || "")), h("span", { class: "count" }, String(items.length))), h("ul", {}, ...items.map((m) => h("li", {}, textOf(m)))), h("button", { type: "button", class: "linkbtn", onclick: () => k === "terbit" ? showCover() : goStep(k) }, t("Lengkapkan maklumat"), icon("arrow"))));
    };
    const problems = (status?.problems ?? []).map((p) => ({ ...p, step: undefined }));
    const live = model.card.status === "live";
    const stateCopy = live ? [t("Kad anda sudah diterbitkan"), t("Pautan ini boleh dikongsi dengan tetamu.")]
      : model.card.status === "paid" ? [t("Pakej anda sudah diaktifkan"), status?.ready ? t("Bina pratonton terkini, kemudian terbitkan.") : t("Lengkapkan maklumat, bina pratonton, kemudian terbitkan.")]
      : [t("Kad ini belum diterbitkan"), t("Lengkapkan maklumat, bina pratonton dan aktifkan pakej dahulu.")];
    const slugBox = slugEditor();
    form.replaceChildren(...[
      h("div", { class: "step-head" }, h("p", { class: "overline" }, t("Langkah {i} daripada {n}", { i: steps.length, n: steps.length })), h("h2", { tabindex: "-1" }, t("Pautan kad")), h("p", { class: "quiet" }, t(STEP_INTRO.terbit))),
      h("div", { class: `notice ${live ? "ok" : "warning"}`, role: "status" }, icon(live ? "check" : "clock"), h("span", { class: "msg" }, h("strong", {}, stateCopy[0]), h("span", {}, stateCopy[1]))),
      !status?.ready ? h("section", { class: "group" }, h("h3", { class: "sec" }, t("Yang belum lengkap")), h("div", { class: "todos" }, ...group(status?.missing ?? [], (m) => t(m.label)))) : h("div", { class: "notice ok" }, icon("check"), h("span", { class: "msg" }, h("strong", {}, t("Semua maklumat wajib sudah lengkap")))),
      problems.length ? h("section", { class: "group" }, h("h3", { class: "sec" }, t("Perlu dibetulkan")), h("ul", { class: "problems" }, ...problems.map((p) => h("li", {}, h("strong", {}, p.field), ": ", p.message)))) : null,
      h("section", { class: "group" }, h("h3", { class: "sec" }, t("Alamat kad")), slugBox),
      h("section", { class: "group", id: "share-cover" }, h("h3", { class: "sec" }, t("Paparan pautan di WhatsApp")),
        control_(coverField).node),
      h("section", { class: "group" }, h("h3", { class: "sec" }, t("Pratonton kad anda")), previewPanel()),
      h("section", { class: "group publish" }, h("h3", { class: "sec" }, live ? t("Kongsi dan urus") : t("Terbitkan")), publishPanel()),
      h("section", { class: "group" }, h("h3", { class: "sec" }, t("Pakej")),
        h("p", {}, h("strong", {}, t(tierEntry()?.label || "")), " ", culturePill(themeEntry()?.culture || "modern")),
        tierEntry()?.priceRM ? h("p", { class: "quiet" }, h("s", {}, `RM${tierEntry().regularPriceRM}`), ` RM${tierEntry().priceRM} · `, t("bayaran sekali")) : null)
    ].filter(Boolean));
  }

  /** On the Pautan kad step the side shows how the link looks when shared: the cover picture, the address, the names, date and place. */
  function showCover() { form.querySelector("#share-cover")?.scrollIntoView({ block: "center" }); }
  function sharePreview() {
    const cover = model.assets.find((a) => a.kind === "cover");
    const src = cover ? media.url(cover) : themeCoverUrl(model.draft.theme);
    const d = design();
    const host = (model.publish?.url ? new URL(model.publish.url).host : location.host);
    return h("div", { class: "share-card" },
      h("div", { class: "share-img", style: `--tone:${toneOf(d)}` }, src ? h("img", { src, alt: t("Gambar paparan pautan") }) : d ? artImage(d, { alt: "" }) : null),
      h("div", { class: "share-copy" }, h("p", { class: "overline" }, host), h("h3", {}, model.card.names || t("Kad tanpa nama")),
        h("p", { class: "quiet" }, [eventDate(model.draft.date?.start, model.card.lang), model.draft.venue?.area].filter(Boolean).join(" · "))),
      h("p", { class: "small" }, src ? t("Contoh paparan pautan di WhatsApp.") : t("Tambah gambar paparan untuk WhatsApp."), " ",
        h("button", { type: "button", class: "linkbtn", onclick: showCover }, src ? t("Tukar gambar") : t("Tambah gambar"))));
  }

  // ----- the preview of the customer's own card: built by the build server, usually in a few seconds; required before buying
  let previewTimer = null, publishTimer = null, repaintPublish = null;
  const stopPolling = () => { clearTimeout(previewTimer); previewTimer = null; clearTimeout(publishTimer); publishTimer = null; repaintPublish = null; };
  function previewPanel() {
    stopPolling();
    const box = h("div", { class: "cd-pv" });
    let pv = model.preview ?? null, busy = false, err = "";
    const paint = () => {
      const state = previewPanelState(pv);
      const build = (label) => h("button", { type: "button", class: "btn primary", disabled: busy || !model.status?.ready, onclick: start }, label);
      const url = pv?.url ? new URL(pv.url, location.origin).href : "";
      const kids = [];
      if (!model.status?.ready) kids.push(h("p", { class: "muted" }, t("Lengkapkan semua maklumat wajib dahulu, kemudian bina pratonton.")));
      if (state === "none") kids.push(h("p", { class: "muted" }, t("Lihat kad anda sendiri, dengan nama, gambar dan pilihan anda, sebelum membeli.")), build(t("Bina pratonton")));
      if (state === "working") kids.push(h("p", { role: "status", class: "cd-working" }, t("Sedang membina pratonton… biasanya mengambil masa kurang seminit.")));
      if (state === "failed") kids.push(h("p", { class: "err", role: "alert" }, t("Pratonton tidak dapat dibina. Cuba lagi.")), build(t("Cuba lagi")));
      if (state === "outdated") kids.push(h("div", { class: "hh-banner warn", role: "status" }, h("span", { class: "msg" }, t("Kad ini diubah selepas pratonton ini dibina. Bina semula sebelum membeli."))), build(t("Bina pratonton baharu")));
      if (state === "ready") kids.push(h("p", { class: "cd-ok" }, icon("check"), t("Pratonton kad anda sudah sedia")));
      if ((state === "ready" || state === "outdated" || (state === "working" && url)) && url) {
        kids.push(
          h("div", { class: "cd-pv-frame" }, h("iframe", { src: url, title: t("Pratonton kad anda"), loading: "lazy", referrerpolicy: "no-referrer" })),
          h("p", { class: "muted cd-small" }, expiryText(pv.expiresAt)),
          h("div", { class: "cd-pv-acts" },
            h("a", { class: "btn light slim", href: url, target: "_blank", rel: "noopener noreferrer" }, t("Buka pratonton")),
            h("button", { type: "button", class: "btn light slim", onclick: () => copyText(url) }, icon("copy"), t("Salin pautan"))),
          h("p", { class: "muted cd-small" }, t("Pautan ini hanya untuk anda dan keluarga. Ia tidak muncul di Google.")));
        if (state === "ready") kids.push(h("button", { type: "button", class: "linkbtn", disabled: busy, onclick: start }, t("Bina semula")));
      }
      if (err) kids.push(h("p", { class: "err", role: "alert" }, err));
      box.replaceChildren(...kids);
      repaintPublish?.();
    };
    const poll = async () => {
      if (!view.isConnected) return;
      try { pv = model.preview = await api.getCardPreview(id); err = ""; } catch (e) { if (isSignedOut(e)) return ctx.signIn(); }
      paint();
      if (previewWorking(pv)) previewTimer = setTimeout(poll, 2500);
    };
    async function start() {
      busy = true; err = ""; paint();
      try {
        const state = await saver.flush();                       // the preview is of what the server has: save what is waiting first
        if (["error", "retrying", "conflict"].includes(state)) throw Object.assign(new Error("not saved"), { code: "not_saved" });
        pv = model.preview = await api.startCardPreview(id);
      } catch (e) { err = e?.code === "not_saved" ? t("Perubahan anda belum disimpan. Semak sambungan, kemudian cuba lagi.") : cardErrorMessage(e); }
      busy = false; paint();
      if (previewWorking(pv)) previewTimer = setTimeout(poll, 2500);
    }
    paint();
    void poll();
    return box;
  }

  // ----- publishing: the real card, at its own address. Needs the package to be activated, a complete card and a preview of the card as it is now.
  function publishPanel() {
    const box = h("div", { class: "cd-pub" });
    let pub = model.publish ?? null, busy = false, err = "", confirmDown = false;
    const pkg = packagePanel({ api, card: model.card, tiers: catalogue.tiers || [] });   // made once: paint() only places it
    const REASONS = {
      incomplete: t("Lengkapkan semua maklumat wajib dahulu."),
      preview: t("Bina dan lihat pratonton terkini kad anda dahulu. Anda hanya boleh menerbitkan selepas itu.")
    };
    const paint = () => {
      const state = publishPanelState(pub);
      const gate = publishGate({ card: model.card, status: model.status, preview: model.preview });
      const kids = [];
      if (state === "working") kids.push(h("p", { role: "status", class: "cd-working" }, t("Sedang menerbitkan kad anda…")));
      else {
        if (state === "live" || state === "changed") {
          kids.push(h("p", { class: "cd-ok" }, icon("check"), t("Kad anda sudah diterbitkan")));
          kids.push(h("div", { class: "live-url" }, icon("link"), h("a", { href: pub.url, target: "_blank", rel: "noopener noreferrer" }, pub.url.replace(/^https?:\/\//, ""))));
          kids.push(h("div", { class: "cd-pv-acts" },
            h("a", { class: "btn light slim", href: pub.url, target: "_blank", rel: "noopener noreferrer" }, t("Buka kad")),
            h("button", { type: "button", class: "btn light slim", onclick: () => copyText(pub.url) }, icon("copy"), t("Salin pautan")),
            h("a", { class: "btn light slim", href: `https://wa.me/?text=${encodeURIComponent(pub.url)}`, target: "_blank", rel: "noopener noreferrer" }, icon("whatsapp"), t("Kongsi di WhatsApp"))));
          kids.push(h("div", { class: "cd-pv-acts" },
            h("a", { class: "btn primary slim", href: new URL("admin/", pub.url).href, target: "_blank", rel: "noopener noreferrer" }, icon("user"), t("Buka Papan RSVP")),
            h("a", { class: "btn light slim", href: `/app/cards/${id}/guests`, onclick: (e) => { e.preventDefault(); ctx.go(`/app/cards/${id}/guests`); } }, t("Urus RSVP dan ucapan tetamu"))));
        }
        if (state === "live" || state === "changed") kids.push(confirmDown
          ? h("div", { class: "cd-down", role: "group" },
              h("p", { class: "cd-small" }, t("Kad akan hilang serta-merta daripada pautan ini dan tetamu tidak dapat melihatnya. Anda boleh menerbitkannya semula bila-bila masa.")),
              h("div", { class: "cd-pv-acts" },
                h("button", { type: "button", class: "btn danger slim", disabled: busy, onclick: takeDown }, t("Ya, tarik balik")),
                h("button", { type: "button", class: "btn light slim", disabled: busy, onclick: () => { confirmDown = false; paint(); } }, t("Batal"))))
          : h("button", { type: "button", class: "linkbtn", onclick: () => { confirmDown = true; paint(); } }, t("Tarik balik kad ini")));
        if (state === "changed") kids.push(h("div", { class: "hh-banner warn", role: "status" }, h("span", { class: "msg" }, t("Anda mengubah kad selepas ia diterbitkan. Kad yang dilihat tetamu masih yang lama sehingga anda menerbitkannya semula."))));
        if (state === "failed") kids.push(h("p", { class: "err", role: "alert" }, pub.error === "changed" ? t("Kad diubah selepas anda menekan Terbitkan. Lihat pratonton sekali lagi, kemudian terbitkan.") : t("Kad tidak dapat diterbitkan. Cuba lagi.")));
        const label = state === "live" ? t("Terbitkan semula") : state === "changed" ? t("Terbitkan semula") : t("Terbitkan kad");
        if (state !== "live" && gate.reason !== "payment") kids.push(h("button", { type: "button", class: "btn primary", disabled: busy || !gate.ok, onclick: start }, label));
        if (!gate.ok && state !== "live" && REASONS[gate.reason]) kids.push(h("p", { class: "quiet" }, REASONS[gate.reason]));
        if ((!gate.ok && gate.reason === "payment" && state !== "live") || model.card.tier === "basic") kids.push(pkg.node);   // pay, or move up to Premium
        if (gate.ok && state !== "live") kids.push(h("p", { class: "muted cd-small" }, t("Kad yang diterbitkan akan dapat dilihat oleh sesiapa yang ada pautannya.")));
      }
      if (err) kids.push(h("p", { class: "err", role: "alert" }, err));
      box.replaceChildren(...kids);
    };
    const poll = async () => {
      if (!view.isConnected) return;
      const wasWorking = publishPanelState(pub) === "working";
      try { pub = model.publish = await api.getCardPublish(id); err = ""; } catch (e) { if (isSignedOut(e)) return ctx.signIn(); }
      if (wasWorking && publishPanelState(pub) !== "working") { await reload(); return; }          // it just finished: the card's own status (live) changed, so draw the step again from the server
      paint();
      if (publishPanelState(pub) === "working") publishTimer = setTimeout(poll, 2500);
    };
    async function takeDown() {
      busy = true; err = ""; paint();
      try { await api.unpublishCard(id); toast(t("Kad ditarik balik")); await reload(); return; }
      catch (e) { err = cardErrorMessage(e); }
      busy = false; confirmDown = false; paint();
    }
    async function start() {
      busy = true; err = ""; paint();
      try {
        const state = await saver.flush();
        if (["error", "retrying", "conflict"].includes(state)) throw Object.assign(new Error("not saved"), { code: "not_saved" });
        pub = model.publish = await api.publishCard(id);
      } catch (e) {
        err = e?.code === "not_saved" ? t("Perubahan anda belum disimpan. Semak sambungan, kemudian cuba lagi.") : cardErrorMessage(e);
      }
      busy = false; paint();
      if (publishPanelState(pub) === "working") publishTimer = setTimeout(poll, 2500);
    }
    repaintPublish = paint;
    paint();
    void poll();
    return box;
  }

  function slugEditor() {
    if (model.card.status === "live") return h("div", { class: "slug" }, h("p", {}, h("strong", {}, model.card.slug)), h("p", { class: "muted cd-small" }, t("Alamat kad tidak boleh diubah selepas diterbitkan.")));
    const origin = location.origin;
    const input = h("input", { type: "text", value: model.card.slug, maxlength: 40, autocapitalize: "none", spellcheck: "false", "aria-label": t("Alamat kad") });
    const result = h("span", { class: "muted cd-small", role: "status" });
    const save = h("button", { type: "button", class: "btn light slim", disabled: true }, t("Simpan alamat"));
    const suggest = h("button", { type: "button", class: "linkbtn", onclick: () => { const g = model.draft.couple?.groom?.short || model.draft.couple?.groom?.name, b = model.draft.couple?.bride?.short || model.draft.couple?.bride?.name; const [x, y] = model.draft.couple?.first === "bride" ? [b, g] : [g, b]; input.value = suggestSlug(x || "", y || ""); input.dispatchEvent(new Event("input")); } }, t("Cadangkan daripada nama"));
    let timer = null, ok = false;
    input.addEventListener("input", () => {
      clearTimeout(timer); ok = false; save.disabled = true; result.className = "muted cd-small"; result.textContent = "";
      const value = input.value.trim().toLowerCase();
      if (value === model.card.slug) return;
      timer = setTimeout(async () => {
        try { const r = await api.checkCardSlug(id, value); ok = r.ok; result.className = r.ok ? "cd-ok cd-small" : "err cd-small"; result.textContent = r.ok ? t("Alamat ini boleh digunakan.") : r.problem; save.disabled = !r.ok; } catch (e) { result.textContent = cardErrorMessage(e); }
      }, 400);
    });
    save.addEventListener("click", async () => {
      save.disabled = true;
      try { const r = await api.setCardSlug(id, input.value.trim().toLowerCase()); model.card = r.card; model.status = r.status; model.version = r.card.version; toast(t("Alamat disimpan")); paintChrome(); drawStep(); } catch (e) { result.className = "err cd-small"; result.textContent = cardErrorMessage(e); save.disabled = !ok; }
    });
    return h("div", { class: "slug" }, h("div", { class: "slug-row" }, h("span", { class: "muted" }, `${origin.replace(/^https?:\/\//, "")}/`), input), result, h("div", { class: "slug-acts" }, suggest, save));
  }

  // ----- assemble
  const back = async () => { await saver.flush(); go(`/app/cards/${id}`); };
  const aside = h("aside", { class: "ed-aside", "aria-label": t("Contoh kad") });
  const paintAside = () => {
    if (step.id === "terbit") aside.replaceChildren(sharePreview());
    else if (aside.firstChild !== preview.node) aside.replaceChildren(preview.node);
  };
  const drawStepBase = drawStep;
  drawStep = () => { drawStepBase(); paintAside(); };
  view.append(
    h("div", { class: "ed-head" },
      h("div", { class: "title-copy" }, h("button", { type: "button", class: "back", onclick: back }, icon("back"), t("Urus kad")), overline, title),
      h("div", { class: "ed-tools" }, pill, review)),
    tabs,
    h("div", { class: "ed-body" }, form, aside),
    h("footer", { class: "ed-foot" }, progress, h("span", { class: "navs" }, showPreview, prev, next)));
  show(page(view));
  paintChrome(); drawStep(); preview.update(previewState());
  return view;
}

let instantList = null;
/** The themes with an instant sample site (/preview/index.json, synced from the engine): theme-lang keys. */
function instantPreviews() {
  return (instantList ||= fetch("/preview/index.json").then((r) => (r.ok ? r.json() : [])).then((list) => new Set((Array.isArray(list) ? list : []).map((x) => `${x.theme}-${x.lang}`))).catch(() => new Set()));
}
