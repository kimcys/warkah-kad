import { VENUE_ARTS } from "@warkah/card-kit";
import "../landing.css";
import "../guides.css";
import "../hero-art.css";
import kit from "@warkah/card-kit/catalogue.json";
import { h, icon } from "../lib/dom.js";
import { t } from "../lib/i18n.js";
import { siteFooter, siteHeader, navLink, mailTo, PUBLIC_LINKS, pen } from "../lib/chrome.js";
import { scrollMotion } from "../lib/scroll-motion.js";
import { homeSeo } from "../lib/seo-site.js";
import { getApi } from "../lib/api.js";
import { FAMILIES, artImage, filmArtwork, openFilm, printArtwork, designLine, designTile, familyName, loadDesigns, matches, releaseTiles, themeCoverUrl, toneOf } from "../lib/catalog.js";
import { DELIVERY, PRINT_CARDS, PRINT_PDF, PRINT_DIMENSIONS, VIDEO, deliveryNote, deliveryShort } from "../lib/print-prices.js";
import { guidesTeaser } from "../lib/guides-kit.js";
import { heroArt } from "../lib/hero-art.js";
import { GUIDES, HOME_GUIDES, MASCOT } from "../lib/guides-content.js";

/** What a design can be bought as: the website (a package), the PDF only, printed cards, or the motion video. `was`: a promo's old price, struck through; `time`: how long it takes. */
export const PRODUCT_CHOICES = () => [
  { id: "digital", title: t("Kad digital (laman web)"), sub: t("Satu pautan dengan RSVP, ucapan, lokasi dan atur cara. Pakej Asas atau Premium."), time: deliveryShort("digital"), price: t("RM{a} · RM{b}", { a: kit.tiers.find((x) => x.id === "basic")?.priceRM ?? 39, b: kit.tiers.find((x) => x.id === "full")?.priceRM ?? 59 }) },
  { id: "pdf", title: t("PDF sahaja"), sub: t("E-kad PDF A6 sedia cetak, dengan nama dan butiran majlis anda."), time: deliveryShort("pdf"), price: `RM${PRINT_PDF.priceRM}` },
  { id: "print", title: t("Kad fizikal A6"), sub: t("Dari {n} keping, termasuk e-kad PDF percuma.", { n: PRINT_CARDS[0][0] }), time: deliveryShort("print"), price: t("dari RM{n}", { n: PRINT_CARDS[0][1] }) },
  { id: "video", title: t("Video gerak"), sub: t("Video jemputan {s} saat untuk WhatsApp dan media sosial, dengan nama dan butiran majlis anda.", { s: VIDEO.seconds }), time: deliveryShort("video"), price: `RM${VIDEO.priceRM}`, was: `RM${VIDEO.wasRM}` }
];
/** A product's price, with the old one struck through during a promo. */
export const priceTag = (p) => [p.was ? h("s", { class: "price-was", "aria-label": t("Harga asal {p}", { p: p.was }) }, p.was) : null, p.was ? " " : null, p.price];
import { COLOUR_FAMILIES, DRESS_COLOURS } from "../lib/dress-palettes.js";
const MAX_COLOURS = 5;
// the card address shown in the examples on this page
const SHOWN_DOMAIN = "kad.warkah.com.my";

// The public site at /: the landing page, and the catalogue at /#koleksi (handoff: keep the catalogue on the root path for now,
// because every other one-segment path is a couple's card address). Choosing a design carries its theme key, and the package
// picked on this page, into /app/cards/new, through the email sign-in.
const TIER_KEY = "wk-tier";
const STATE_KEY = "wk-catalog";
export const chosenTier = () => { try { return sessionStorage.getItem(TIER_KEY) || ""; } catch { return ""; } };
const rememberTier = (id) => { try { sessionStorage.setItem(TIER_KEY, id); } catch { /* private mode */ } };
const readState = () => { try { return JSON.parse(sessionStorage.getItem(STATE_KEY)) || {}; } catch { return {}; } };
const saveState = (s) => { try { sessionStorage.setItem(STATE_KEY, JSON.stringify(s)); } catch { /* private mode */ } };

const tierLabel = (id) => kit.tiers.find((x) => x.id === id)?.label || "";
const offered = kit.features.filter((f) => f.offered !== false);

const AYAT_LIST = kit.steps.flatMap((s) => s.fields).find((f) => f.path === "ayat.id")?.options || [];

function privacySection() {
  const safeguards = [
    ["frame", "Pengasingan data", "Senarai RSVP setiap kad diasingkan. Pemilik kad lain tidak boleh melihat nama tetamu anda."],
    ["lock", "Penyulitan data", "Cloudflare menyulitkan butiran kad dan gambar yang disimpan pada pelayannya."],
    ["hide", "Paparan terhad", "Sebahagian alamat e-mel anda disembunyikan dalam senarai kad pentadbir."],
    ["user", "Pengesahan dua langkah", "Pentadbir Warkah perlu memasukkan kod e-mel dan kod aplikasi pengesah untuk log masuk."],
    ["clock", "Log audit", "Kami merekodkan aktiviti seperti log masuk dan muat turun senarai RSVP untuk menyiasat isu keselamatan."],
    ["place", "Lokasi data", "Penyedia perkhidmatan kami mungkin menyimpan atau memproses data anda di luar Malaysia."],
    ["seal", "Hak anda di bawah PDPA", "Anda boleh menghubungi kami untuk meminta akses kepada data peribadi anda atau membetulkannya."]
  ];
  return h("section", { class: "band shell", id: "pdpa", "aria-labelledby": "pdpa-title" },
    h("header", { class: "band-head" },
      h("h2", { class: "two-tone", id: "pdpa-title" }, h("span", {}, t("Keselamatan data")), t("Cara kami menjaga privasi anda.")),
      h("p", { class: "lede" }, t("Warkah Kad komited untuk mematuhi Akta Perlindungan Data Peribadi 2010 (PDPA) Malaysia."))),
    h("div", { class: "privacy-grid" }, ...safeguards.map(([symbol, title, body]) =>
      h("article", {}, h("span", { class: "privacy-icon", "aria-hidden": "true" }, icon(symbol)),
        h("h3", {}, t(title)), h("p", {}, t(body))))),
    h("a", { class: "privacy-notice", href: "/privasi" }, t("Baca Notis Privasi"), icon("arrow")));
}

const faq = () => [
  [t("Gambar apa yang muncul apabila saya kongsi pautan di WhatsApp?"), t("Setiap rekaan kad digital disertakan dengan gambar paparan pautan yang sepadan. Di bahagian Pautan kad, pilih Tukar gambar untuk memuat naik gambar sendiri. Pilih Kembali ke gambar asal untuk menggunakan semula gambar rekaan.")],
  [t("Perlukah tetamu memuat turun aplikasi?"), t("Tidak. Tetamu hanya membuka pautan di pelayar telefon. RSVP dan ucapan dihantar terus dari kad.")],
  [t("Bolehkah saya ubah kad selepas diterbitkan?"), t("Boleh. Ubah butiran, bina pratonton baharu, kemudian terbitkan semula. Pautan kad anda kekal sama.")],
  [t("Siapa boleh melihat pratonton saya?"), t("Hanya orang yang anda beri pautan pratonton. Ia tidak muncul di Google dan tamat selepas tujuh hari.")],
  [t("Bagaimana kad diaktifkan?"), t("Bina dan lihat pratonton kad anda dahulu, percuma. Apabila sedia, pilih pakej dan bayar dalam talian melalui CHIP (FPX, kad, DuitNow QR atau e-dompet). Pakej aktif serta-merta dan anda boleh terus menerbitkan.")],
  [t("Siapa boleh melihat senarai RSVP?"), t("Hanya anda, selepas log masuk. Tetamu nampak jumlah kehadiran dan ucapan yang dipaparkan pada kad, bukan senarai nama penuh.")],
  [t("Bolehkah saya semak RSVP dari telefon, seperti aplikasi?"), t("Boleh, untuk kad laman web. Selepas kad diterbitkan, buka Papan RSVP di telefon. Di Android, tekan Pasang aplikasi. Di iPhone, tekan Kongsi, kemudian Tambah ke Skrin Utama. Ikon mohor Warkah muncul di skrin utama, dan anda terus nampak siapa yang hadir. Tiada muat turun dari App Store atau Play Store. Ia boleh digunakan sehingga 30 hari selepas majlis.")],
  [t("Bolehkah saya tukar rekaan kemudian?"), t("Boleh, sebelum diterbitkan. Nama dan butiran majlis yang telah diisi tidak hilang.")],
  [t("Bolehkah saya pilih wajah pengantin dan lukisan tempat?"), t("Boleh, dalam pakej Premium. Pilih daripada 80 wajah lelaki dan 80 wajah perempuan, dan {n} lukisan tempat seperti masjid, rumah kaca atau jeti tasik. Semuanya dilukis dalam warna rekaan anda.", { n: VENUE_ARTS.length })],
  [t("Bolehkah saya lihat rupa kad semasa mengisi butiran?"), t("Boleh. Pratonton langsung di sebelah borang menunjukkan rekaan pilihan anda, dan setiap perubahan (nama, tarikh, tempat, atur cara, warna pakaian, kod QR lokasi) dipaparkan serta-merta. Gambar dan wajah pilihan dipaparkan dalam pratonton peribadi sebelum diterbitkan.")],
  [t("Bolehkah saya pilih ayat Al-Quran dan tema warna pakaian?"), t("Boleh, dalam pakej Premium. Pilih satu daripada {n} ayat tentang perkahwinan, lengkap dengan terjemahan. Untuk tema warna, pilih sehingga lima warna satu demi satu. Warna rekaan kad tidak berubah.", { n: AYAT_LIST.length })],
  [t("Ada kad bercetak?"), t("Ada. Tempah kad fizikal untuk dapatkan e-kad PDF percuma atau beli PDF sahaja pada harga RM15. Kami hantar draf melalui WhatsApp untuk semakan dan sehingga 3 pusingan pindaan. Cetakan bermula selepas pengesahan anda.")],
  [t("Berapa lama kad saya siap?"), t("Pautan e-kad boleh siap serta-merta selepas anda selesai mengisi butiran majlis dan membuat pembayaran. E-kad PDF siap dalam {p}–{q} hari bekerja dan video gerak dalam {v}–{w} hari bekerja. Kad bercetak siap dalam {a} hingga {b} hari bekerja, kemudian dipos kepada anda. Tempoh dikira selepas bayaran. Jika semakan draf dan pindaan mengambil masa lebih lama, kad anda juga siap lebih lewat.", { p: DELIVERY.pdf.min, q: DELIVERY.pdf.max, v: DELIVERY.video.min, w: DELIVERY.video.max, a: DELIVERY.print.min, b: DELIVERY.print.max })],
  [t("Berapa lama kad saya kekal?"), t("Kad anda kekal sehingga 60 hari selepas tarikh majlis. Selepas itu kad, jawapan RSVP, ucapan tetamu, gambar dan fail dipadam secara automatik. Kami menghantar e-mel peringatan kira-kira 7 hari sebelum itu, supaya anda sempat memuat turun senarai tetamu dan fail anda. Rekod bayaran disimpan.")],
  [t("Ada video jemputan?"), t("Ada. Video gerak ialah video jemputan {s} saat (MP4 menegak) mengikut rekaan pilihan anda, dengan nama, tarikh dan atur cara majlis. Harga RM{p} (biasa RM{was}). Kami hubungi anda melalui WhatsApp untuk pilihan lagu, kemudian hantar draf dengan sehingga 3 pusingan pindaan.", { s: VIDEO.seconds, p: VIDEO.priceRM, was: VIDEO.wasRM })]
];

// the landing page's face showcase: a few of each, spread across the styles (hair, songkok, tudung)
const SHOW_FACES = { groom: ["m01", "m04", "m09", "m12", "m17", "m23", "m31", "m40", "m52", "m64", "m71", "m78"], bride: ["f01", "f04", "f09", "f15", "f22", "f26", "f30", "f38", "f47", "f55", "f66", "f80"] };
const faceImg = (id) => h("img", { src: `/builder/faces/${id}.svg`, alt: "", loading: "lazy", decoding: "async", width: 200, height: 230 });

/** The detail of one design: the original front/back poster, its name, family and code, and "Guna rekaan ini". Returns focus to the trigger. */
let sampleList;
/** The designs with a sample e-card website: "<theme>-<lang>" keys from /preview/index.json. */
export const sampleSites = () => (sampleList ||= fetch("/preview/index.json").then((r) => (r.ok ? r.json() : [])).then((l) => new Set((Array.isArray(l) ? l : []).map((x) => `${x.theme}-${x.lang}`))).catch(() => new Set()));

/**
 * The design's detail. onUse(design, product): with `products` (the default when choosing a new design) the customer picks what to buy it as
 * (website, PDF only, printed cards); with a useLabel (changing a card's design) there is one button.
 */
export function openDesign(d, { onUse, useLabel = "", note = "" } = {}) {
  const products = !useLabel;
  const trigger = document.activeElement;
  const title = h("h2", { id: "design-title", tabindex: "-1" }, d.name);
  const dialog = h("dialog", { class: "dlg design-dlg", "aria-labelledby": "design-title" },
    h("div", { class: "design-dlg-in" },
      h("div", { class: "design-dlg-art", style: `--tone:${toneOf(d)}` }, printArtwork(d)),
      h("div", { class: "design-dlg-copy" },
        h("button", { type: "button", class: "iconbtn close", "aria-label": t("Tutup"), onclick: () => dialog.close() }, icon("close")),
        h("p", { class: "overline" }, designLine(d)),
        title,
        d.description ? h("p", { class: "lede" }, d.description) : null,
        products ? null : h("ul", { class: "ticks" },
          h("li", {}, icon("check"), t("Nama, tarikh dan tempat anda menggantikan contoh")),
          h("li", {}, icon("check"), t("Lihat pratonton kad anda sendiri sebelum dibayar"))),
        note ? h("p", { class: "quiet" }, note) : null,
        products ? h("div", { class: "product-pick", role: "group", "aria-label": t("Pilih produk") },
          h("p", { class: "product-pick-head" }, t("Pilih cara anda mahu rekaan ini")),
          ...PRODUCT_CHOICES().map((p, i) => h("button", { type: "button", class: `product-opt${i === 0 ? " main" : ""}`, onclick: () => { dialog.close(); onUse?.(d, p.id); } },
            h("span", { class: "product-opt-text" }, h("strong", {}, p.title), h("small", {}, p.sub), h("small", { class: "product-opt-time" }, p.time)),
            h("span", { class: "product-opt-price" }, ...priceTag(p), icon("arrow"))))) : null,
        h("div", { class: "actions" },
          products ? null : h("button", { type: "button", class: "btn primary", onclick: () => { dialog.close(); onUse?.(d); } }, useLabel, icon("arrow")),
          h("a", { class: "btn light", href: `/preview/${d.theme}-ms/`, target: "_blank", rel: "noopener", hidden: true, "data-sample": d.theme }, icon("play"), t("Lihat contoh e-kad")),
          // the design's 30 s Video gerak, in the same player as the tile's round badge
          d.film ? h("button", { type: "button", class: "btn light", onclick: (e) => openFilm(d, e.currentTarget) }, icon("play"), t("Tonton video gerak")) : null,
          d.poster ? h("a", { class: "btn light", href: d.poster, target: "_blank", rel: "noopener" }, t("Poster penuh")) : null))));
  // the design's sample e-card website, when it has been built (engine: npm run previews)
  sampleSites().then((set) => { const a = dialog.querySelector("[data-sample]"); if (a && set.has(`${d.theme}-ms`)) a.hidden = false; });
  dialog.addEventListener("close", () => { dialog.remove(); trigger?.focus?.(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);
  dialog.showModal();
  title.focus();
  return dialog;
}

export function landing({ go }) {
  const root = h("div", { class: "site" });
  const main = h("main", { id: "main" });
  let signedIn = !!getApi().user;
  const header = () => siteHeader({ go, progress: true, home: signedIn ? "/app/cards" : "/",
    links: PUBLIC_LINKS(location.hash === "#koleksi" || location.hash === "#rekaan" ? "rekaan" : ""),
    actions: [navLink(go, "/app/cards", signedIn ? t("Kad saya") : t("Log masuk"), { class: "btn quiet slim" }), navLink(go, "/#koleksi", t("Mula percuma"), { class: "btn primary slim hide-sm" })] });
  let bar = header();
  // signed in already (a session cookie): the brand and the header lead to the customer's cards
  if (!signedIn) getApi().whenAuth().then((u) => { if (u && bar.isConnected) { signedIn = true; const fresh = header(); bar.replaceWith(fresh); bar = fresh; } }).catch(() => {});
  root.append(bar, main, siteFooter({ go }));

  const useDesign = (d, product = "digital") => {
    const q = new URLSearchParams({ theme: d.theme, product });
    if (chosenTier() && product === "digital") q.set("tier", chosenTier());
    go(`/app/cards/new?${q}`);
  };
  const detail = (d) => openDesign(d, { onUse: useDesign, note: chosenTier() ? t("Pakej dipilih: {tier}. Anda boleh tukar sebelum draf dicipta.", { tier: tierLabel(chosenTier()) }) : "" });

  // the scroll motion of the home page (src/lib/scroll-motion.js, shared with Warkah Kenang): headings and panels rise in, rows of
  // cards come in one after another, the step pictures and the venue drawing drift a little
  let stopMotion = () => {};
  function draw() {
    if (!root.isConnected && main.childElementCount) return;   // left the page
    stopMotion();
    releaseTiles(main);
    const fresh = header(); bar.replaceWith(fresh); bar = fresh;
    if (location.hash === "#koleksi") { main.replaceChildren(catalogView({ go, detail })); homeSeo([], t); document.title = t("Koleksi reka bentuk") + " · Warkah Kad"; return; }
    main.replaceChildren(home({ go, detail }));
    homeSeo(main.querySelectorAll(".faq details"), t);
    stopMotion = scrollMotion(main, {
      blocks: ".band > .two-tone, .band-head, .show-card, .adm-win, .adm-copy, .print > *, .plans-foot, .band > .btn, .final > *, .privacy-notice, .gd-teaser-head, .gd-all",
      groups: ".stats, .how, .fam-row, .diff, .plans, .faq, .privacy-grid, .gd-grid",
      drift: ".how-art, .vs-stage, .cs-art"
    });
    const target = location.hash && document.getElementById(location.hash.slice(1));
    if (target) requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
  }
  const onHash = () => {
    if (!root.isConnected) { stopMotion(); return window.removeEventListener("hashchange", onHash); }
    const wasCatalog = main.querySelector(".catalog");
    // a section of the home page (Koleksi, Ciri, Pakej...) while the home page is showing: just glide to it
    const target = !wasCatalog && location.hash !== "#koleksi" && location.hash && document.getElementById(location.hash.slice(1));
    if (target) { target.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return; }
    draw();
    if (wasCatalog || location.hash === "#koleksi") window.scrollTo(0, location.hash === "#koleksi" ? readState().y || 0 : 0);
  };
  window.addEventListener("hashchange", onHash);
  draw();
  if (location.hash === "#koleksi") requestAnimationFrame(() => window.scrollTo(0, readState().y || 0));
  return root;
}

/* ---------- the landing page ---------- */

const pickCodes = ["F11", "O14", "W8", "V13", "B4", "C2"];
const byCodes = (list, codes) => { const found = codes.map((c) => list.find((d) => d.code === c)).filter(Boolean); return found.length >= 3 ? found : list.slice(0, codes.length); };
const word = (text, i) => h("span", { class: "hero-word", style: `--d:${i * 70}ms` }, text);
// The hero's pictures (option C): seven objects around the headline and Dovi flying in, placed for a 1440 px wide window and,
// for smaller screens, two above the headline and three under the buttons (src/lib/hero-art.js).
const HERO_ART = {
  items: [
    { src: "/brand/hero/bunga-telur.webp", small: "/brand/hero/bunga-telur-200.webp", priority: "high", wide: [5, 9, 220, -8], narrow: [5, "top", 4, 70] },
    { src: "/brand/hero/music.webp", small: "/brand/hero/music-200.webp", wide: [20, 7, 140, 6], narrow: [78, "top", 10, 58] },
    { src: "/brand/hero/calendar.webp", wide: [81, 8, 200, 7] },
    { src: "/brand/hero/location-pin.webp", small: "/brand/hero/location-pin-200.webp", wide: [85, 36, 160, 5], narrow: [60, "bottom", 22, 70] },
    { src: "/brand/hero/ring-box.webp", small: "/brand/hero/ring-box-200.webp", wide: [3, 50, 190, 6], narrow: [4, "bottom", 30, 84] },
    { src: "/brand/hero/envelope.webp", wide: [17, 78, 180, -4] },
    { src: "/brand/hero/gift-box.webp", wide: [57, 80, 160, -6] }
  ],
  dovi: { still: "/brand/mascot/dovi-terbang.webp", stillSmall: "/brand/mascot/dovi-terbang-200.webp", moving: "/brand/mascot/dovi-terbang-anim.webp", movingSmall: "/brand/mascot/dovi-terbang-anim-256.webp", wide: [75, 60, 290], narrow: [27, "bottom", 0, 128] }
};

function home({ go, detail }) {
  // the small first line says what this is in the words people search for ("kad kahwin digital"), inside the heading so it counts as one
  const title = h("h1", { class: "hero-title" },
    h("span", { class: "hero-kicker" }, t("Kad kahwin digital dengan RSVP")),
    word(t("Kad kahwin"), 0), " ", word(t("yang"), 1), " ", word(t("terasa"), 2), h("br", { class: "hero-br" }), " ",
    word(t("peribadi"), 3), " ", word(t("untuk"), 4), " ", word(t("anda."), 5));

  // the window: the real catalogue in miniature, a family per tab
  const winGrid = h("div", { class: "win-grid" });
  const winTabs = h("div", { class: "win-tabs", role: "group", "aria-label": t("Keluarga reka bentuk") });
  const winCount = h("span", { class: "win-pill" }, icon("search"), t("Cari nama atau kod"));
  let all = [];
  const showFamily = (key) => {
    for (const b of winTabs.children) b.setAttribute("aria-pressed", String(b.dataset.family === key));
    const list = (key ? all.filter((d) => d.family === key) : all).slice(0, 8);
    winGrid.replaceChildren(...list.map((d) => h("button", { type: "button", class: "win-item", onclick: () => detail(d) },
      h("span", { class: "win-shot" }, artImage(d, { kind: "still", alt: "" })), h("span", { class: "win-name" }, d.name, h("small", {}, designLine(d))))));
  };
  winTabs.append(...[["", t("Semua")], ...Object.entries(FAMILIES).slice(0, 5).map(([k, f]) => [k, f.name])].map(([key, name]) =>
    h("button", { type: "button", "data-family": key, "aria-pressed": "false", onclick: () => showFamily(key) }, name)));

  const stepArt = h("div", { class: "how-art fan" });
  const shareArt = h("span", { class: "share-thumb" });
  const families = h("div", { class: "fam-row" });
  const famLead = h("p", { class: "lede" }, t("Bunga, moden, minimalis, cat air, comel, vintaj dan batik. Cari dengan nama atau kod cetakan seperti O14."));

  loadDesigns().then((list) => {
    all = list;
    const picks = byCodes(list, pickCodes);
    showFamily("");
    winCount.replaceChildren(icon("search"), t("{n} rekaan", { n: list.length }));
    stepArt.replaceChildren(...[picks[0], picks[3] || picks[1], picks[2]].filter(Boolean).map((d) => h("span", {}, artImage(d, { kind: "still", alt: "" }))));
    shareArt.replaceChildren(h("img", { src: themeCoverUrl("modern-gingham-letter"), alt: "", loading: "lazy" }));
    famLead.textContent = t("{n} rekaan dalam tujuh keluarga. Cari dengan nama atau kod cetakan seperti O14.", { n: list.length });
    families.replaceChildren(...Object.entries(FAMILIES).map(([key, f]) => {
      const mine = list.filter((d) => d.family === key);
      return h("a", { class: "fam", href: "/#koleksi", onclick: openFamily(key) },
        h("span", { class: "fam-art" }, ...mine.slice(0, 2).map((d) => h("span", {}, artImage(d, { kind: "still", alt: "" })))),
        h("span", { class: "fam-copy" }, h("strong", {}, f.name), h("small", {}, t("{n} rekaan", { n: mine.length }))));
    }));
  });

  const openFamily = (key) => (e) => { e.preventDefault(); saveState({ ...readState(), family: key, y: 0 }); location.hash = "#koleksi"; };

  // Kenang's ink treatment for launch prices. Draw once as the prices enter view.
  const priceLine = (plan) => {
    const current = h("strong", {}, `RM${plan.priceRM}`);
    const old = plan.regularPriceRM > plan.priceRM ? h("s", {}, `RM${plan.regularPriceRM}`) : null;
    const line = h("p", { class: "plan-price" }, current, old, h("span", {}, t("sekali bayar")));
    if (!old) return line;
    const mark = (target, path) => target.insertAdjacentHTML("beforeend",
      `<svg aria-hidden="true" viewBox="0 0 180 80" preserveAspectRatio="none"><path pathLength="1" vector-effect="non-scaling-stroke" d="${path}"/></svg>`);
    mark(current, "M145 10 C116 -4 8 8 4 41 S103 88 157 62 C200 40 162 3 95 5 C30 6 0 25 6 49 C14 79 139 84 170 51 C184 35 168 15 127 9");
    mark(old, "M1 52 Q87 38 179 27");
    if (window.IntersectionObserver && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      line.classList.add("ink-wait");
      const observer = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        line.classList.remove("ink-wait");
      });
      observer.observe(line);
    }
    return line;
  };
  const plans = kit.tiers.map((plan) => {
    const included = offered.filter((f) => plan.features === "all" || plan.features.includes(f.key));
    const featured = plan.id === "full";
    return h("article", { class: `plan${featured ? " featured" : ""}` },
      h("div", { class: "plan-top" }, h("h3", {}, t(plan.label)), featured ? h("span", { class: "plan-flag" }, t("Paling lengkap")) : null),
      priceLine(plan),
      h("p", { class: "plan-note" }, t(plan.note)),
      h("a", { class: `btn ${featured ? "primary" : "light"}`, href: "/#koleksi", onclick: (e) => { e.preventDefault(); rememberTier(plan.id); location.hash = "#koleksi"; } }, t("Pilih {plan}", { plan: plan.label })),
      h("ul", { class: "ticks" }, ...included.map((f) => h("li", {}, icon("check"), t(f.label)))));
  });


  // ---- the two pickers, shown as the builder shows them: a character-select grid with the chosen pair on a stage ----
  const pair = { groom: "m01", bride: "f01" };
  const stage = { groom: h("span", { class: "cs-art" }), bride: h("span", { class: "cs-art" }) };
  const paintStage = () => { for (const w of ["groom", "bride"]) stage[w].replaceChildren(faceImg(pair[w])); };
  const csGrid = h("div", { class: "cs-grid", role: "group", "aria-label": t("Contoh wajah pengantin") });
  const faceCell = (who, id) => h("button", { type: "button", class: "cs-cell", "data-id": id, "aria-pressed": String(pair[who] === id), "aria-label": t("Contoh wajah {id}", { id: id.toUpperCase() }),
    onclick: () => { pair[who] = id; paintStage(); for (const b of csGrid.children) b.setAttribute("aria-pressed", String(pair[b.dataset.id[0] === "m" ? "groom" : "bride"] === b.dataset.id)); } }, faceImg(id));
  csGrid.append(...SHOW_FACES.groom.slice(0, 6).map((id) => faceCell("groom", id)), ...SHOW_FACES.bride.slice(0, 6).map((id) => faceCell("bride", id)),
    ...SHOW_FACES.groom.slice(6).map((id) => faceCell("groom", id)), ...SHOW_FACES.bride.slice(6).map((id) => faceCell("bride", id)));
  paintStage();
  const tryFaces = async () => {
    const { openFacePicker } = await import("../lib/pickers.js");
    openFacePicker({ value: { ...pair }, onKeep: (v) => { pair.groom = v.groom || "m01"; pair.bride = v.bride || "f01"; paintStage(); for (const b of csGrid.children) b.setAttribute("aria-pressed", String(pair[b.dataset.id[0] === "m" ? "groom" : "bride"] === b.dataset.id)); } });
  };

  let venue = "masjid";
  const venueBig = h("img", { class: "vs-big", src: "/builder/venues/masjid.svg", alt: t("Lukisan Masjid") });
  const venueName = h("strong", {}, "Masjid");
  const venueRow = h("div", { class: "vs-row", role: "radiogroup", "aria-label": t("Lukisan tempat") });
  const pickVenue = (id, label) => { venue = id; venueBig.src = `/builder/venues/${id}.svg`; venueBig.alt = t("Lukisan {name}", { name: label }); venueName.textContent = label;
    for (const b of venueRow.children) b.setAttribute("aria-checked", String(b.dataset.id === venue)); };
  venueRow.append(...VENUE_ARTS.map(({ id, label }) => h("button", { type: "button", class: "vs-cell", role: "radio", "data-id": id, "aria-label": label, "aria-checked": String(id === venue), onclick: () => pickVenue(id, label) },
    h("img", { src: `/builder/venues/${id}.svg`, alt: "", loading: "lazy" }), h("span", {}, label))));


  // ---- the verse and the dress-code palette: two smaller cards, each opening the builder's own picker ----
  const ayatAr = h("p", { class: "mini-ar", lang: "ar", dir: "rtl" }, "وَمِنْ آيَاتِهِ أَنْ خَلَقَ لَكُم مِّنْ أَنفُسِكُمْ أَزْوَاجًا لِّتَسْكُنُوا إِلَيْهَا");
  const ayatRef = h("strong", { class: "mini-ref" }, "Surah Ar-Rum (30:21)");
  const showAyat = async (id) => {
    const { AYAT_OPTIONS } = await import("../lib/pickers.js");
    const a = AYAT_OPTIONS.find((x) => x.id === id) || AYAT_OPTIONS[0];
    ayatAr.textContent = a.arabic.replace(/…/g, ""); ayatRef.textContent = `Surah ${a.surah} (${a.ref})`;
  };
  const ayatChips = h("div", { class: "mini-chips", role: "group", "aria-label": t("Contoh ayat") }, ...AYAT_LIST.slice(0, 5).map((o, i) =>
    h("button", { type: "button", class: "chip", "aria-pressed": String(i === 0), onclick: (e) => { for (const b of ayatChips.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); void showAyat(o.value); } }, o.label.replace(/ \(.*$/, ""))));
  const tryAyat = async () => { const { openAyatPicker } = await import("../lib/pickers.js"); openAyatPicker({ onKeep: (id) => void showAyat(id) }); };

  // dress-code colours: up to five, picked one at a time (the builder's own picker)
  let chosen = ["Sage", "Dusty pink", "Krim"].map((n) => DRESS_COLOURS.find((c) => c.label.toLowerCase() === n.toLowerCase())).filter(Boolean);
  if (chosen.length < 3) chosen = DRESS_COLOURS.filter((_, i) => i % 11 === 3).slice(0, 3);
  const palBig = h("div", { class: "mini-dabs" });
  const palName = h("strong", { class: "mini-ref" });
  const showColours = (list) => {
    chosen = list.slice(0, MAX_COLOURS);
    palBig.replaceChildren(...chosen.map((c) => h("span", {}, h("i", { class: "dab", style: `--dab:${c.hex}` }), h("small", {}, t(c.label)))));
    palName.textContent = t("{n} daripada {max} warna dipilih", { n: chosen.length, max: MAX_COLOURS });
    for (const b of palRow.children) b.setAttribute("aria-pressed", String(chosen.some((c) => c.hex === b.dataset.hex)));
  };
  const toggle = (c) => {
    const on = chosen.some((x) => x.hex === c.hex);
    if (on) showColours(chosen.filter((x) => x.hex !== c.hex));
    else if (chosen.length < MAX_COLOURS) showColours([...chosen, c]);
  };
  const palRow = h("div", { class: "mini-pals swatches", role: "group", "aria-label": t("Warna pakaian") }, ...COLOUR_FAMILIES.flatMap(([fam]) => DRESS_COLOURS.filter((c) => c.family === fam).slice(0, 2)).map((c) =>
    h("button", { type: "button", class: "mini-pal one", "data-hex": c.hex, "aria-pressed": "false", "aria-label": t(c.label), title: t(c.label), onclick: () => toggle(c) }, h("i", { class: "dab", style: `--dab:${c.hex}` }))));
  showColours(chosen);
  const tryPalette = async () => { const { openColourPicker } = await import("../lib/pickers.js"); openColourPicker({ value: chosen, onKeep: (rows) => showColours(rows) }); };

  const extras = h("div", { class: "show-mini" },
    h("article", { class: "mini-card" },
      h("div", { class: "show-copy" },
        h("small", {}, t("Ayat Al-Quran")),
        h("h3", {}, t("{n} ayat tentang perkahwinan. Pilih yang paling bermakna.", { n: AYAT_LIST.length })),
        h("p", {}, t("Setiap ayat lengkap dengan teks Arab, rujukan surah dan terjemahan Melayu."))),
      h("div", { class: "mini-stage" }, ayatAr, ayatRef, ayatChips),
      h("button", { type: "button", class: "btn light", onclick: tryAyat }, t("Lihat semua ayat"), icon("arrow"))),
    h("article", { class: "mini-card" },
      h("div", { class: "show-copy" },
        h("small", {}, t("Tema warna pakaian")),
        h("h3", {}, t("Pilih sehingga lima warna, satu demi satu.")),
        h("p", {}, t("{n} warna dalam tujuh keluarga, dicalit seperti di kad anda. Cuba tekan warna di bawah. Warna rekaan kad kekal seperti asal.", { n: DRESS_COLOURS.length }))),
      h("div", { class: "mini-stage" }, palBig, palName, palRow),
      h("button", { type: "button", class: "btn light", onclick: tryPalette }, t("Lihat semua warna"), icon("arrow"))));

  const personal = h("section", { class: "band shell", id: "peribadi" },
    h("div", { class: "band-head" },
      h("h2", { class: "two-tone" }, h("span", {}, t("Peribadi")), t("Wajah anda, tempat anda.")),
      h("p", { class: "lede" }, t("Wajah pengantin, lukisan tempat, ayat Al-Quran dan tema warna pakaian. Semuanya pilihan anda, dan rekaan kad kekal seperti asal."))),
    h("div", { class: "show" },
      h("article", { class: "show-card faces" },
        h("div", { class: "show-copy" },
          h("small", {}, t("Wajah pengantin")),
          h("h3", {}, t("160 wajah doodle. Pilih yang paling mirip.")),
          h("p", {}, t("80 wajah lelaki dengan potongan rambut, songkok atau kopiah. 80 wajah perempuan bertudung dalam pelbagai gaya, atau berambut. Pilih seperti memilih watak, kemudian lihat pasangan anda berdiri bersama.")),
          h("button", { type: "button", class: "btn primary", onclick: tryFaces }, icon("grid"), t("Cuba pilih wajah"))),
        h("div", { class: "cs", "aria-label": t("Contoh pemilih wajah") },
          csGrid,
          h("div", { class: "cs-stage" },
            h("span", { class: "cs-slot" }, stage.groom, h("i", { class: "cs-plinth" }), h("b", {}, t("Pengantin lelaki"))),
            h("span", { class: "cs-heart", "aria-hidden": "true" }, "♥"),
            h("span", { class: "cs-slot" }, stage.bride, h("i", { class: "cs-plinth" }), h("b", {}, t("Pengantin perempuan")))))),
      h("article", { class: "show-card venues" },
        h("div", { class: "show-copy" },
          h("small", {}, t("Lukisan tempat")),
          h("h3", {}, t("Tetamu kenal tempatnya sebelum tiba.")),
          h("p", {}, t("Pilih daripada {n} lukisan untuk halaman lokasi, daripada rumah kampung hingga teres bumbung. Kami juga boleh pilihkan lukisan berdasarkan nama tempat majlis anda.", { n: VENUE_ARTS.length }))),
        h("div", { class: "vs" },
          h("div", { class: "vs-stage" }, venueBig, h("i", { class: "cs-plinth wide" }), venueName),
          venueRow)),
      extras));

  // ---- what is different: only things the product does today ----
  const DIFF = [
    ["play", t("Rekaan bergerak, bukan gambar statik"), t("Setiap rekaan dibuka dengan animasi sendiri, dan ada poster depan dan belakang dengan kod cetakan.")],
    ["user", t("Wajah, tempat dan ayat pilihan anda"), t("160 wajah doodle pengantin, {venues} lukisan tempat, {n} ayat Al-Quran dan sehingga lima warna pakaian.", { venues: VENUE_ARTS.length, n: AYAT_LIST.length })],
    ["eye", t("Pratonton langsung dalam rekaan pilihan"), t("Setiap nama, tarikh, tempat, atur cara dan warna yang anda taip terus muncul dalam rekaan yang dipilih, termasuk kod QR lokasi. Percuma, bayar hanya apabila sudah yakin.")],
    ["check", t("Papan RSVP mengikut pihak"), t("Tetamu memilih pihak pengantin lelaki atau perempuan. Kira kehadiran setiap pihak dan muat turun CSV.")],
    ["gift", t("Senarai hadiah yang boleh dikongsi"), t("Hadiah dari RM500 boleh dikongsi beberapa tetamu, bersama kod QR DuitNow.")],
    ["link", t("Satu pautan, kekal sama"), t("Ubah butiran bila-bila masa dan terbitkan semula. Tetamu tidak perlu pautan baharu atau aplikasi.")]
  ];
  const diff = h("section", { class: "band shell", id: "beza" },
    h("h2", { class: "two-tone" }, h("span", {}, t("Apa yang berbeza")), t("Dibina untuk majlis Melayu, dengan teliti.")),
    h("div", { class: "diff" }, ...DIFF.map(([ic, title, body]) => h("article", { class: "diff-item" }, h("span", { class: "diff-ico" }, icon(ic)), h("h3", {}, title), h("p", {}, body)))));

  // ---- the owner's pages: Kad saya, Papan RSVP, the card's own address ----
  const slugInput = h("input", { type: "text", value: "aiman-alyana", maxlength: 40, spellcheck: "false", autocapitalize: "none", "aria-label": t("Alamat kad anda") });
  const slugUrl = h("span", { class: "adm-url-slug" }, "aiman-alyana");
  slugInput.addEventListener("input", () => { const v = slugInput.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+/, "").slice(0, 40); if (v !== slugInput.value) slugInput.value = v; slugUrl.textContent = v || "…"; });
  const stat = (n, label) => h("p", { class: "adm-stat" }, h("strong", {}, n), h("span", {}, label));
  const guest = (name, n, yes) => h("li", {}, h("span", { class: "adm-av" }, name[0]), h("span", { class: "adm-guest" }, h("b", {}, name), h("small", {}, yes ? t("{n} orang · Hadir", { n }) : t("Tidak dapat hadir"))), h("span", { class: `adm-tag ${yes ? "ok" : ""}` }, yes ? t("Hadir") : t("Tidak")));
  const admin = h("section", { class: "band shell", id: "urus" },
    h("div", { class: "band-head" },
      h("h2", { class: "two-tone" }, h("span", {}, t("Halaman pengurusan")), t("Semua jawapan tetamu, di satu tempat.")),
      h("p", { class: "lede" }, t("Setiap kad ada halaman pengurusan sendiri. Pilih alamat kad anda, lihat siapa yang hadir, baca ucapan, muat turun senarai tetamu dan kemas kini kad bila-bila masa."))),
    h("div", { class: "adm" },
      h("div", { class: "adm-win", "aria-hidden": "true" },
        h("div", { class: "adm-bar" }, h("i"), h("i"), h("i"), h("span", { class: "adm-url" }, `${SHOWN_DOMAIN}/`, slugUrl)),
        h("div", { class: "adm-body" },
          h("div", { class: "adm-head" }, h("div", {}, h("small", {}, t("Papan RSVP")), h("strong", {}, "Aiman & Alyana")), h("span", { class: "adm-live" }, t("Diterbitkan"))),
          h("div", { class: "adm-stats" }, stat("248", t("tetamu hadir")), stat("96", t("jawapan")), stat("41", t("ucapan"))),
          h("ul", { class: "adm-list" }, guest("Pak Long Hamid", 6, true), guest("Kak Ina & keluarga", 4, true), guest("Farid", 1, false), guest("Cikgu Rosnah", 2, true)),
          h("div", { class: "adm-acts" }, h("span", {}, icon("download"), t("Muat turun CSV")), h("span", {}, t("Sunting kad")), h("span", {}, t("Kongsi pautan"))))),
      h("div", { class: "adm-copy" },
        h("article", { class: "adm-slug" },
          h("small", {}, t("Alamat kad sendiri")),
          h("h3", {}, t("Pautan yang mudah diingat.")),
          h("p", {}, t("Pilih alamat kad anda semasa membina. Cuba taip di bawah:")),
          h("label", { class: "adm-field" }, h("span", {}, `${SHOWN_DOMAIN}/`), slugInput)),
        h("ul", { class: "ticks adm-ticks" },
          h("li", {}, icon("check"), t("Kad saya: semua kad anda, draf dan yang telah diterbitkan")),
          h("li", {}, icon("check"), t("Papan RSVP: siapa hadir, berapa orang, dan jumlah terkini")),
          h("li", {}, icon("check"), t("Ucapan tetamu dan senarai hadiah dalam satu halaman")),
          h("li", {}, icon("check"), t("Muat turun senarai tetamu (CSV) untuk katering dan susunan meja")),
          h("li", {}, icon("check"), t("Sunting butiran dan terbit semula, pautan kekal sama"))),
        h("article", { class: "adm-phone" },
          h("img", { src: "/brand/pwa/card-192.png", alt: "", width: 56, height: 56, loading: "lazy" }),
          h("div", {}, h("h3", {}, t("Papan RSVP di skrin utama telefon")),
            h("p", {}, t("Setiap kad laman web yang diterbitkan boleh dipasang di telefon Android atau iPhone. Sekali tekan ikon mohor Warkah, terus nampak siapa yang hadir dan ucapan terbaru. Tiada muat turun dari App Store atau Play Store.")))))));

  // ---- printed extras ----
  const printRows = PRINT_CARDS.map(([n, rm]) => {
    const path = `/app/cards/new?product=print&quantity=${n}`;
    return h("tr", {},
      h("th", { scope: "row" }, h("a", { href: path, onclick: (event) => { event.preventDefault(); go(path); } }, t("{n} keping", { n }))),
      h("td", {}, `RM${rm}`, icon("arrow")));
  });
  // ---- the motion video: a design's film playing beside its price ----
  const filmStage = h("div", { class: "vid-stage" });
  loadDesigns().then((list) => {
    const d = list.find((x) => x.code === "B14" && x.film) || list.find((x) => x.film);
    if (!d) return;
    filmStage.replaceChildren(filmArtwork(d, { hd: true, lazy: true }),
      h("button", { type: "button", class: "btn light slim", onclick: (e) => openFilm(d, e.currentTarget) }, icon("sound"), t("Tonton dengan muzik")));
  });
  const video = h("section", { class: "band shell", id: "video" },
    h("div", { class: "band-head" },
      h("h2", { class: "two-tone" }, h("span", {}, t("Video gerak")), t("Jemputan yang bergerak, untuk WhatsApp dan media sosial.")),
      h("p", { class: "lede" }, t("Setiap rekaan dalam koleksi ada video gerak {s} saat. Tekan bulatan di atas kad dalam koleksi untuk menontonnya.", { s: VIDEO.seconds }))),
    h("div", { class: "vid" },
      filmStage,
      h("article", { class: "print-card wide" },
        h("small", {}, t("Video gerak")),
        h("h3", {}, t("Video jemputan {s} saat", { s: VIDEO.seconds })),
        priceLine({ priceRM: VIDEO.priceRM, regularPriceRM: VIDEO.wasRM }),
        h("ul", { class: "ticks" },
          h("li", {}, icon("check"), t("MP4 menegak 9:16, sedia dikongsi di WhatsApp, Instagram dan TikTok")),
          h("li", {}, icon("check"), t("Nama, tarikh, tempat dan atur cara majlis anda")),
          h("li", {}, icon("check"), t("Draf melalui WhatsApp, sehingga 3 pusingan pindaan")),
          h("li", {}, icon("check"), deliveryShort("video"))),
        h("a", { class: "btn primary", href: "/app/cards/new?product=video", onclick: (e) => { e.preventDefault(); go("/app/cards/new?product=video"); } }, t("Tempah video gerak"), icon("arrow")))));

  const print = h("section", { class: "band shell", id: "cetak" },
    h("div", { class: "band-head" },
      h("h2", { class: "two-tone" }, h("span", {}, t("Cetakan")), t("Untuk tetamu yang mahu kad di tangan.")),
      h("p", { class: "lede" }, t("Selepas bayaran disahkan, admin Warkah akan menghubungi anda melalui WhatsApp untuk semakan draf. Sehingga 3 pusingan pindaan disertakan."))),
    h("div", { class: "print" },
      h("article", { class: "print-card" },
        h("small", {}, t("Cetak sendiri")),
        h("h3", {}, PRINT_PDF.label),
        h("p", { class: "plan-price" }, h("strong", {}, `RM${PRINT_PDF.priceRM}`), h("span", {}, t("sekali bayar"))),
        h("ul", { class: "ticks" },
          h("li", {}, icon("check"), t("Muka depan dan belakang, dengan nama dan butiran anda")),
          h("li", {}, icon("check"), t("Saiz A6 ({size})", { size: PRINT_DIMENSIONS })),
          h("li", {}, icon("check"), t("Fail sedia cetak untuk kedai cetak pilihan anda")),
          h("li", {}, icon("check"), t("Terima PDF melalui WhatsApp")),
          h("li", {}, icon("check"), deliveryShort("pdf"))),
        h("a", { class: "btn light", href: "/app/cards/new?product=pdf", onclick: (e) => { e.preventDefault(); go("/app/cards/new?product=pdf"); } }, t("Beli PDF"))),
      h("article", { class: "print-card wide" },
        h("small", {}, t("Kad fizikal")),
        h("h3", {}, t("Kad Fizikal A6")),
        h("p", { class: "quiet" }, t("Pilih kuantiti untuk menempah. Harga termasuk e-kad PDF percuma. Caj penghantaran mengikut negeri.")),
        h("p", { class: "quiet" }, deliveryNote("print")),
        h("div", { class: "price-table" },
          h("table", {},
            h("thead", {}, h("tr", {}, h("th", { scope: "col" }, t("Kuantiti")), h("th", { scope: "col" }, t("Harga A6")))),
            h("tbody", {}, ...printRows))),
        h("a", { class: "btn primary", href: "/app/cards/new?product=print", onclick: (e) => { e.preventDefault(); go("/app/cards/new?product=print"); } }, t("Tempah kad fizikal"), icon("arrow")))));

  const hero = h("section", { class: "hero" },
    h("div", { class: "hero-copy ha-host" },
      heroArt(HERO_ART),
      title,
      h("p", { class: "hero-lead" }, t("Pilih rekaan, isi butiran majlis, kongsi satu pautan. RSVP dan ucapan tetamu terus masuk ke akaun anda.")),
      h("div", { class: "hero-cta" },
        h("a", { class: "btn primary", href: "/#koleksi" }, t("Pilih rekaan")),
        h("a", { class: "btn light", href: "/#pakej" }, t("Lihat pakej"), icon("arrow"))),
      h("p", { class: "hero-note" }, t("Percuma untuk bina dan lihat pratonton. Bayar sekali dari RM{p}.", { p: Math.min(...kit.tiers.map((x) => x.priceRM)) }))),
    h("div", { class: "win-wrap" },
      h("div", { class: "win" },
        h("div", { class: "win-bar" }, h("strong", { class: "win-name-top" }, t("Koleksi")), winTabs, winCount),
        winGrid,
        h("a", { class: "btn light win-more", href: "/#koleksi" }, t("Lihat semua rekaan"), icon("arrow")))));
  requestAnimationFrame(() => requestAnimationFrame(() => hero.classList.add("in")));

  const figures = [
    [kit.themes.length, "rekaan beranimasi"], [160, "wajah doodle pengantin"],
    [VENUE_ARTS.length, "lukisan tempat"], [Math.min(PRINT_PDF.priceRM, ...kit.tiers.map((x) => x.priceRM)), "harga serendah, sekali bayar", "RM"]
  ];
  // [count, caption, prefix]: only the number counts up
  const stats = h("section", { class: "shell stats", "aria-label": t("Warkah Kad dalam angka") },
    ...figures.map(([n, label, prefix = ""]) => h("p", {}, h("strong", {}, h("b", {}, prefix + n)), h("span", {}, t(label)))));
  loadDesigns().then((list) => {
    figures[0][0] = list.length;
    const counters = stats.querySelectorAll("strong > b");
    const paint = (progress) => figures.forEach(([n, , prefix = ""], i) => {
      counters[i].textContent = prefix + Math.round(progress * n);
    });
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !window.IntersectionObserver) return paint(1);
    paint(0);
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const x = Math.max(0, Math.min(1, (now - start) / 1300));
        paint(1 - (1 - x) ** 3);
        if (x < 1 && stats.isConnected) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    observer.observe(stats);
  });

  return h("div", { class: "home" },
    hero,
    stats,
    h("section", { class: "band shell", id: "tradisi" },
      h("img", { class:"tradisi-art", src:"/brand/hero/tradisi.webp", alt:"", width:900, height:600, decoding:"async" }),
      h("div", { class: "band-head" },
        h("h2", { class: "two-tone" }, t("Untuk majlis Melayu, Cina dan India")),
        h("p", { class: "lede" }, t("Raikan adat keluarga anda dengan kad digital, PDF, kad fizikal atau video jemputan. Pilih tajuk majlis, bahasa dan kalendar yang sesuai.")))),

    h("section", { class: "band shell", id: "cara" },
      h("h2", { class: "two-tone" }, h("span", {}, t("Cara ia berfungsi")), pen(t("Tiga langkah, satu pautan."))),
      h("div", { class: "how" },
        h("article", { class: "how-card" }, stepArt,
          h("div", { class: "how-copy" }, h("small", {}, t("Langkah 1")), h("h3", {}, t("Pilih rekaan")), h("p", {}, t("Lihat setiap rekaan bergerak, buka poster penuhnya, kemudian pilih yang paling dekat dengan majlis anda.")))),
        h("article", { class: "how-card" },
          h("div", { class: "how-art form", "aria-hidden": "true" },
            h("span", { class: "mock-field" }, h("small", {}, t("Pengantin")), "Aiman & Alyana"),
            h("span", { class: "mock-field" }, h("small", {}, t("Tarikh")), t("Sabtu, 14 Jun 2027")),
            h("span", { class: "mock-field" }, h("small", {}, t("Tempat")), "Dewan Seri Kenanga"),
            h("span", { class: "mock-saved" }, h("i"), t("Disimpan"))),
          h("div", { class: "how-copy" }, h("small", {}, t("Langkah 2")), h("h3", {}, t("Isi maklumat")), h("p", {}, t("Nama, masa dan lokasi. Setiap perubahan terus dipaparkan dalam pratonton langsung rekaan anda, dan disimpan sendiri.")))),
        h("article", { class: "how-card" },
          h("div", { class: "how-art share", "aria-hidden": "true" },
            h("span", { class: "mock-share" }, shareArt, h("span", {}, h("b", {}, "kad.warkah.com.my/aiman-alyana"), h("small", {}, t("Jemputan Walimatulurus"))))),
          h("div", { class: "how-copy" }, h("small", {}, t("Langkah 3")), h("h3", {}, t("Jemput tetamu")), h("p", {}, t("Kongsi pautan di WhatsApp dengan gambar yang sepadan dengan rekaan kad anda, atau muat naik gambar sendiri. Lihat jawapan dan ucapan tetamu di Papan RSVP.")))))),

    h("section", { class: "band shell", id: "rekaan" },
      h("div", { class: "band-head" }, h("h2", { class: "two-tone" }, h("span", {}, t("Koleksi")), t("Rekaan sebenar, bukan templat kosong.")), famLead),
      families,
      h("a", { class: "btn light", href: "/#koleksi", onclick: openFamily("") }, t("Lihat semua rekaan"), icon("arrow"))),

    personal,
    diff,
    admin,

    h("section", { class: "band shell", id: "pakej" },
      h("h2", { class: "two-tone" }, h("span", {}, t("Pakej")), t("Satu bayaran. Tiada langganan.")),
      h("div", { class: "plans" }, ...plans),
      h("p", { class: "plans-foot" }, t("Bina draf dan pratonton tanpa bayaran. Apabila sedia, bayar dalam talian dan butang Terbitkan terus dibuka."), " ", deliveryNote("digital"), " ",
        h("a", { href: mailTo(t("Salam, saya berminat dengan Warkah Kad. Boleh bantu saya pilih pakej?")) }, t("Tanya melalui e-mel")))),

    print,
    video,
    privacySection(),

    // Panduan & alat: the two tools and two guides, with Dovi reading (src/lib/guides-content.js)
    guidesTeaser({ go, items: HOME_GUIDES.map((slug) => GUIDES.find((g) => g.slug === slug)), mascot: MASCOT, sectionClass: "band shell" }),

    h("section", { class: "band shell faq-band", id: "soalan" },
      h("h2", { class: "two-tone" }, h("span", {}, t("Soalan lazim")), t("Sebelum anda bermula.")),
      h("div", { class: "faq" }, ...faq().map(([q, a]) => h("details", {}, h("summary", {}, q, icon("plus")), h("p", {}, a))))),

    h("section", { class: "band shell final" },
      h("h2", { class: "two-tone" }, h("span", {}, t("Jemputan anda,")), pen(t("siap dalam satu petang."))),
      h("p", { class: "lede" }, t("Percuma untuk membina dan melihat pratonton.")),
      h("div", { class: "actions centered" },
        h("a", { class: "btn primary", href: "/#koleksi" }, t("Pilih rekaan")),
        navLink(go, "/app/cards", t("Log masuk"), { class: "btn light" }))));
}

/* ---------- the catalogue: family chips, search by name or code, a count, the grid ---------- */

export function catalogView({ go, detail, inApp = false }) {
  const state = { q: "", family: "", ...readState() };
  const input = h("input", { type: "search", id: "catalog-q", value: state.q, placeholder: t("Cari nama atau kod rekaan"), autocomplete: "off", enterkeyhint: "search" });
  const clear = h("button", { type: "button", class: "search-clear", "aria-label": t("Kosongkan carian"), hidden: !state.q, onclick: () => { input.value = ""; input.dispatchEvent(new Event("input")); input.focus(); } }, icon("close"));
  const chips = h("div", { class: "chips", role: "group", "aria-label": t("Keluarga reka bentuk") });
  const count = h("p", { class: "result-count", role: "status", "aria-live": "polite" }, t("Memuatkan rekaan…"));
  const grid = h("div", { class: "grid" });
  let designs = [];

  const tier = inApp ? "" : chosenTier();
  const tierNote = tier ? h("p", { class: "tier-note" }, icon("check"), t("Pakej {tier} dipilih.", { tier: tierLabel(tier) }), " ",
    h("a", { href: "/#pakej" }, t("Tukar pakej"))) : null;

  const drawChips = () => chips.replaceChildren(...[["", t("Semua rekaan")], ...Object.entries(FAMILIES).map(([k, f]) => [k, f.name])].map(([key, name]) => {
    const n = key ? designs.filter((d) => d.family === key).length : designs.length;
    return h("button", { type: "button", class: "chip", "aria-pressed": String(state.family === key), onclick: () => { state.family = key; drawChips(); render(); } }, name, designs.length ? h("small", {}, String(n)) : null);
  }));
  function render() {
    saveState({ ...state, y: window.scrollY });
    clear.hidden = !input.value;
    releaseTiles(grid);
    const results = designs.filter((d) => matches(d, state.q, state.family));
    count.replaceChildren(results.length ? t("{n} reka bentuk", { n: results.length }) + (state.family ? ` · ${familyName(state.family)}` : "") : t("Tiada rekaan sepadan."));
    if (!results.length) {
      grid.replaceChildren(h("div", { class: "empty" }, h("strong", {}, t("Tiada rekaan sepadan dengan carian anda.")), h("p", {}, t("Cuba nama lain, kod seperti O14, atau semua keluarga.")),
        h("button", { type: "button", class: "btn light slim", onclick: () => { state.q = ""; state.family = ""; input.value = ""; drawChips(); render(); } }, t("Kosongkan carian"))));
      return;
    }
    grid.replaceChildren(...results.map((d, i) => designTile(d, { onOpen: detail, eager: i < 3 })));
  }
  input.addEventListener("input", () => { state.q = input.value; render(); });
  const onScroll = () => { if (!grid.isConnected) return window.removeEventListener("scroll", onScroll); saveState({ ...state, y: window.scrollY }); };
  window.addEventListener("scroll", onScroll, { passive: true });

  loadDesigns().then((list) => {
    designs = list;
    drawChips(); render();
  });
  drawChips();

  return h("section", { class: "catalog shell", "aria-labelledby": "catalog-title" },
    h("div", { class: "catalog-head" },
      h("div", {}, h("h1", { id: "catalog-title", tabindex: "-1" }, t("Koleksi reka bentuk")), inApp ? null : h("p", { class: "lede" }, t("Untuk majlis Melayu, Cina dan India")), tierNote),
      h("label", { class: "search", for: "catalog-q" }, h("span", { class: "visually-hidden" }, t("Cari nama atau kod rekaan")), icon("search"), input, clear)),
    chips, count, grid,
    h("p", { class: "catalog-foot quiet" }, t("Setiap rekaan menunjukkan muka depan dan belakang. Tekan gambar kecil untuk membuka poster penuh. Nama dan butiran anda menggantikan contoh dalam pratonton peribadi.")),
    inApp ? null : h("p", { class: "visually-hidden" }, navLink(go, "/", t("Kembali ke laman utama"))));
}
