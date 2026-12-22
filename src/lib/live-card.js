import { resolveWording } from "@warkah/card-kit";
// The live preview beside the builder's form: the customer's own card content, redrawn on every change, in the order the card shows it
// (cover, invitation, the couple, the day and place with its QR codes, the programme, ayat, dress code, music, RSVP, contacts).
// It is drawn here in the browser, so it follows every keystroke; the exact artwork of the design comes with the private preview
// (Semak & terbit), which the server builds. Only switched-on sections are shown; a section without its details shows a short hint.
import QRCode from "qrcode";
import { DAYS, MONTHS, ayatFor, completeDraft, hijriOf, partsIn, timeWords, venueArtFor } from "@warkah/card-kit";
import { h, icon } from "./dom.js";
import { t } from "./i18n.js";
import { faceArt, venueSrc, DOODLE_DEFAULTS } from "./pickers.js";

import { progIcon } from "./programme-icons.js";

const qrCache = new Map();
/** A QR image for a link (same library and settings as the card build), or null while it is being drawn. */
function qrImage(url, onReady) {
  if (!/^https?:\/\/\S+\.\S+/.test(url || "")) return null;
  if (qrCache.has(url)) return h("img", { src: qrCache.get(url), alt: "", class: "lc-qr-img" });
  QRCode.toDataURL(url, { margin: 4, width: 384 }).then((src) => { qrCache.set(url, src); onReady(); }).catch(() => {});
  return h("span", { class: "lc-qr-img wait" });
}

const hint = (text) => h("p", { class: "lc-hint" }, text);
const blank = (v) => v === undefined || v === null || String(v).trim() === "";

/**
 * liveCard() -> { node, update({ draft, features, lang, design, assetUrl, changedPath }) }
 * `assetUrl(kind)` gives the uploaded song's or photos' presence; `changedPath` (the field just edited) scrolls its section into view.
 */
export function liveCard() {
  const scroller = h("div", { class: "lc-scroll" });
  const node = h("div", { class: "lc" }, scroller);
  let last = null, pending = false;

  function draw() {
    pending = false;
    const { draft = {}, features = {}, lang = "ms", design, song, changedPath } = last;
    const e = completeDraft(structuredClone(draft), { slug: "kad", lang });
    const w = resolveWording(e,lang);
    const on = (k) => features[k] === true && !(w && !e.host?.wording?.calendar && !w.religious && ["ayat","doa"].includes(k));
    const g = e.couple?.groom || {}, b = e.couple?.bride || {};
    const [first, second] = (e.couple?.first || "groom") === "bride" ? [b, g] : [g, b];
    const sections = [];
    const sec = (key, title, ...kids) => { const s = h("section", { class: "lc-sec", "data-sec": key }, title ? h("p", { class: "lc-label" }, title) : null, ...kids); sections.push(s); return s; };

    // the day
    let when = null;
    try { if (e.date?.start && !Number.isNaN(Date.parse(e.date.start))) when = partsIn(e.date.start, e.date.timeZone || "Asia/Kuala_Lumpur"); } catch { when = null; }
    let until = null;
    try { if (e.date?.end && !Number.isNaN(Date.parse(e.date.end))) until = partsIn(e.date.end, e.date.timeZone || "Asia/Kuala_Lumpur"); } catch { until = null; }
    const dayLong = when ? `${DAYS[lang][when.weekday]}, ${when.d} ${MONTHS[lang][when.m - 1]} ${when.y}` : "";

    // 1. cover
    sec("cover", "",
      h("p", { class: "lc-kicker" }, w ? w.title : lang === "en" ? "The Wedding of" : "Walimatulurus"),
      h("h2", { class: "lc-names" }, first.short || h("span", { class: "lc-empty" }, t("Nama pendek")), h("span", { class: "lc-amp" }, "&"), second.short || h("span", { class: "lc-empty" }, t("Nama pendek"))),
      dayLong ? h("p", { class: "lc-date" }, dayLong) : hint(t("Tarikh majlis akan dipaparkan di sini.")),
      e.venue?.name ? h("p", { class: "lc-small" }, e.venue.name) : null,
      e.couple?.hashtag ? h("p", { class: "lc-small lc-tag" }, e.couple.hashtag) : null);

    // 2. the invitation
    sec("undangan", t("Undangan"),
      w?.bismillah && h("p",{dir:"rtl"},"بسم الله الرحمن الرحيم"),
      h("p", { class: "lc-body" }, w ? w.greeting : lang === "en" ? "With gratitude to Allah, we" : "Dengan penuh kesyukuran, kami"),
      ...(w ? [w.hosts].filter(Boolean) : e.host.parents).map((p) => h("p", { class: "lc-strong" }, p)),
      w && w.version!==2 && e.host?.wording?.calendar && h("p",{class:"lc-kicker",dir:"auto"},w.title),
      h("p", { class: "lc-body" }, w ? w.invitation : lang === "en" ? "invite you to the wedding of" : "dengan segala hormatnya menjemput ke majlis perkahwinan"),
      h("p", { class: "lc-strong" }, [first.name, first.full].filter(Boolean).join(" ") || t("Nama penuh")),
      h("p", { class: "lc-amp small" }, "&"),
      h("p", { class: "lc-strong" }, [second.name, second.full].filter(Boolean).join(" ") || t("Nama penuh")), w?.alternate && h("p", {}, w.alternate));

    // 3. the couple (Mempelai)
    if (on("mempelai")) {
      const person = (who, p) => h("div", { class: "lc-person" },
        faceArt(e.couple?.face?.[who] || DOODLE_DEFAULTS[who], "", { greet: changedPath === `couple.face.${who}` }),
        h("p", { class: "lc-strong" }, [p.name, p.full].filter(Boolean).join(" ") || t("Nama penuh")),
        w?.version!==2 && e.host?.wording?.[who+"Alternate"] && h("p",{class:"lc-body",dir:"auto"},e.host.wording[who+"Alternate"]),
        p.parentsHtml ? h("p", { class: "lc-small" }, who === "groom" ? (lang === "en" ? "Son of" : "Putera kepada") : (lang === "en" ? "Daughter of" : "Puteri kepada")) : null,
        p.parentsHtml ? (() => { const x = h("p", { class: "lc-body" }); x.innerHTML = p.parentsHtml; return x; })() : null);
      sec("mempelai", t("Pengantin"), ...(w && e.couple?.first==="bride" ? [person("bride", b),person("groom",g)] : [person("groom", g),person("bride", b)]));
    }

    // 4. the day and the place, with the drawing and the QR codes
    const art = venueArtFor(e.venue || {});
    const refresh = () => schedule();
    const qrMaps = qrImage(e.venue?.maps, refresh), qrWaze = qrImage(e.venue?.waze, refresh);
    sec("tempat", t("Tarikh & tempat"),
      dayLong ? h("p", { class: "lc-strong" }, dayLong) : hint(t("Pilih tarikh dan masa di langkah Majlis.")),
      when ? h("p", { class: "lc-small" }, w ? w.secondary : hijriOf(e.date.start, e.date.timeZone || "Asia/Kuala_Lumpur", lang)) : null,
      when ? h("p", { class: "lc-body" }, `${timeWords(when.h, when.min, lang)}${until ? ` – ${timeWords(until.h, until.min, lang)}` : ""}`) : null,
      art ? h("img", { class: "lc-venue", src: venueSrc(art), alt: "" }) : null,
      e.venue?.name ? h("p", { class: "lc-strong" }, e.venue.name) : hint(t("Nama tempat")),
      e.venue?.address ? h("p", { class: "lc-body lc-pre" }, e.venue.address) : null,
      (qrMaps || qrWaze) ? h("div", { class: "lc-qrs" },
        qrMaps ? h("figure", {}, qrMaps, h("figcaption", {}, "Google Maps")) : null,
        qrWaze ? h("figure", {}, qrWaze, h("figcaption", {}, "Waze")) : null)
        : hint(t("Tampal pautan Google Maps dan Waze: kod QR dijana di sini serta-merta.")));

    // 5. the programme
    if (on("programme")) {
      const rows = (e.aturcara || []).filter((r) => !blank(r.label) || !blank(r.time));
      sec("aturcara", t("Atur cara majlis"),
        rows.length ? h("ol", { class: "lc-prog" }, ...rows.map((r) => h("li", {}, progIcon(r.icon), h("span", { class: "lc-prog-what" }, r.label || "…"), h("span", { class: "lc-prog-when" }, r.time || ""))))
          : hint(t("Tambah acara: pilih ikon, tulis nama acara dan masanya.")));
    }

    // 6. extras
    if (on("ayat")) { const a = ayatFor(e.ayat || {}, lang); sec("ayat", t("Ayat Al-Quran"), h("p", { class: "lc-ar", lang: "ar", dir: "rtl" }, a.arabic), h("p", { class: "lc-body" }, a.malay), h("p", { class: "lc-small" }, a.ref)); }
    if (on("dressCode")) {
      const colors = (e.dressCode?.colors || []).filter((c) => c.hex);
      sec("dressCode", e.dressCode?.title || t("Tema Warna"),
        colors.length ? h("div", { class: "dabs lc-dabs" }, ...colors.map((c) => h("span", { class: "palette-dab" }, h("i", { class: "dab", style: `--dab:${c.hex}` }), h("small", {}, c.label))))
          : hint(t("Pilih sehingga lima warna.")));
    }
    if (on("music")) sec("music", t("Lagu latar"), song ? h("p", { class: "lc-body lc-song" }, icon("check"), t("Lagu dimuat naik, dimainkan apabila kad dibuka.")) : h("p", { class: "lc-body lc-song" }, t("Lagu asal Warkah, “Rentak Istana”, dimainkan apabila kad dibuka.")));
    const photo = (src, alt) => h("img", { src, alt, style: "width:100%;max-height:260px;object-fit:contain" });
    const portraits = Object.entries(last.portraits || {}).filter(([, url]) => url);
    if (on("portraits") && portraits.length) sec("portrait", t("Potret pengantin"), ...portraits.map(([who, url]) => photo(url, e.couple?.[who]?.short || "")));
    if (on("gallery") && last.gallery?.length) sec("gallery", t("Galeri"), ...last.gallery.map((g) => photo(g.src, g.alt)));
    if (on("rsvp")) sec("rsvp", "RSVP", h("p", { class: "lc-body" }, t("Tetamu menjawab terus di kad, sehingga {n} orang setiap jawapan.", { n: e.rsvp?.maxGuests || 2 })), h("span", { class: "lc-btn" }, t("Sahkan kehadiran")));
    const contacts = (e.contacts || []).filter((c) => c.name || c.phone);
    if (contacts.length) sec("contacts", t("Untuk dihubungi"), ...contacts.map((c) => h("p", { class: "lc-body" }, h("b", {}, c.name || "…"), c.role ? ` · ${c.role}` : "", c.phone ? h("br") : null, c.phone || "")));

    const y = scroller.scrollTop;
    scroller.replaceChildren(h("div", { class: "lc-paper", style: design?.tone ? `--lc-tone:${design.tone}` : "" }, ...sections));
    scroller.scrollTop = y;

    // follow the field being edited: its section is brought into view (when it is not already) and glows
    const key = sectionFor(changedPath);
    const target = key && scroller.querySelector(`[data-sec="${key}"]`);
    if (target) {
      target.classList.add("lc-glow");
      const top = target.offsetTop, bottom = top + target.offsetHeight;
      const inView = top >= scroller.scrollTop && bottom <= scroller.scrollTop + scroller.clientHeight;
      if (!inView) scroller.scrollTop = Math.max(0, top - 12);
    }
  }
  const schedule = () => { if (!pending && last) { pending = true; requestAnimationFrame(draw); } };
  return { node, update(state) { last = state; schedule(); } };
}

/** Which section of the preview a field belongs to. */
function sectionFor(path = "") {
  if (!path) return "";
  if (/^couple\.(groom|bride)\.short|^couple\.first|^couple\.hashtag/.test(path)) return "cover";
  if (/^couple\.(groom|bride)\.(full|name)/.test(path)) return "undangan";
  if (/^couple\.(groom|bride)\.parentsHtml|^couple\.face/.test(path)) return "mempelai";
  if (/^date|^venue/.test(path)) return "tempat";
  if (/^aturcara/.test(path)) return "aturcara";
  if (/^ayat/.test(path)) return "ayat";
  if (/^dressCode/.test(path)) return "dressCode";
  if (/^music/.test(path)) return "music";
  if (/^rsvp/.test(path)) return "rsvp";
  if (/^portrait/.test(path)) return "portrait";
  if (/^gallery/.test(path)) return "gallery";
  if (/^contacts/.test(path)) return "contacts";
  return "";
}
