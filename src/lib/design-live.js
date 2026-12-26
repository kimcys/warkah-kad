import { garment, GARMENTS } from "@warkah/card-kit";
import { invitingHosts } from "@warkah/card-kit";
import { resolveWording, nameInitial } from "@warkah/card-kit";
// The live preview in the chosen design: the design's own sample site (/preview/<theme>-<lang>/, built by the engine's `npm run previews`)
// runs in the phone frame, and the customer's draft is written into it on every change. Nothing of the sample's own couple is kept:
//   fields     the sample is built with every customer field named in the page (<wk-f data-f="couple.groom.short">, <tspan data-f> in SVG,
//              see the engine's src/lib/live-marks.ts); each gets the customer's value, or nothing while the box is empty
//   rows       the programme and the contacts: as many rows as the customer has (rows cloned from the design's own, extra ones hidden)
//   pictures   doodle faces, the venue drawing and the programme icons are drawn here with the kit's own drawings
//   colours    the palette (html[data-palette], every palette's CSS is in the page) and the dress-code colours, in the design's own tiles
//   sections   a part the customer switched off is hidden
//   dates      the sample's date, in every way the card prints it, swapped for the customer's; the month calendar is drawn again
// The frame is zoomed (not transformed) so its text stays sharp, and it follows the field being edited only when that field is out of sight.
import QRCode from "qrcode";
import { DAYS, MONTHS, ayatFor, completeDraft, doodleFace, hijriOf, htmlToLines, partsIn, sampleFor, time12, timeWords, timelineIcon, venueArt, venueArtFor, VENUE_ARTS } from "@warkah/card-kit";
import { h } from "./dom.js";
import { t } from "./i18n.js";
import { drawMonth } from "./month-grid.js";

const TZ = "Asia/Kuala_Lumpur";
const pad = (n) => String(n).padStart(2, "0");
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const escHtml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const LIVE_ZOOM = 0.7333;

/** Every way a card prints a date and time, keyed by format, for one event. */
function dateForms(e, lang) {
  const out = {};
  try {
    const tz = e.date?.timeZone || TZ;
    const s = partsIn(e.date.start, tz), end = e.date.end ? partsIn(e.date.end, tz) : null;
    const day = DAYS[lang][s.weekday], mon = MONTHS[lang][s.m - 1];
    const native=(lang==="zh" || lang==="ta") ? new Intl.DateTimeFormat(lang==="zh"?"zh-Hans":"ta-MY",{timeZone:tz,day:"numeric",month:"long",year:"numeric"}).format(new Date(e.date.start)) : "";
    Object.assign(out, {
      long: native ? native+" "+day : `${day}, ${s.d} ${mon} ${s.y}`, dmy: native || `${s.d} ${mon} ${s.y}`, dmyUp: `${s.d} ${mon} ${s.y}`.toUpperCase(), my: `${mon} ${s.y}`,
      dots: `${pad(s.d)} · ${pad(s.m)} · ${s.y}`, dots2: `${s.d} · ${pad(s.m)} · ${s.y}`, point: `${pad(s.d)}.${pad(s.m)}.${s.y}`, slash: `${pad(s.d)}/${pad(s.m)}/${s.y}`,
      hijri: hijriOf(e.date.start, tz, lang),
      words: end ? `${timeWords(s.h, s.min, lang)} – ${timeWords(end.h, end.min, lang)}` : timeWords(s.h, s.min, lang),
      t12: end ? `${time12(s.h, s.min)} – ${time12(end.h, end.min)}` : time12(s.h, s.min),
      w1: timeWords(s.h, s.min, lang), a1: time12(s.h, s.min),
      weekday: day, weekdayUp: day.toUpperCase(), mon, monUp: mon.toUpperCase(), monShort: mon.slice(0, 3),
      dd: pad(s.d), d: String(s.d), y: String(s.y), yy: String(s.y).slice(-2), mm: pad(s.m)
    });
  } catch { /* no date yet */ }
  return out;
}
const WHOLE_ONLY = new Set(["weekday", "weekdayUp", "mon", "monUp", "monShort", "dd", "d", "y", "yy", "mm"]);   // short tokens: only a text that is exactly them

/** The value of every field the sample names, for this draft: "couple.groom.short" -> "Aiman", "first.short!initial" -> "A". */
function fieldValues(d, lang) {
  const v = {};
  const firstWho = d.couple?.first === "bride" ? "bride" : "groom";
  const people = { groom: d.couple?.groom || {}, bride: d.couple?.bride || {} };
  people.first = people[firstWho]; people.second = people[firstWho === "groom" ? "bride" : "groom"];
  for (const [who, p] of Object.entries(people)) {
    const prefix = who === "first" || who === "second" ? who : `couple.${who}`;
    for (const k of ["name", "full", "short"]) v[`${prefix}.${k}`] = p[k] || "";
    v[`${prefix}.short!initial`] = nameInitial(p.short || p.name);
    htmlToLines(p.parentsHtml || "").forEach((line, i) => { v[`${prefix}.parentsHtml#${i}`] = line; });
  }
  v["couple.hashtag"] = d.couple?.hashtag || "";
  (d.host?.parents || []).forEach((n, i) => { v[`host.parents.${i}`] = n; });
  v["host.inviteRelation"] = d.host?.inviteRelation || "";
  for (const k of ["name", "area", "address"]) v[`venue.${k}`] = d.venue?.[k] || "";
  (d.aturcara || []).forEach((r, i) => { v[`aturcara.${i}.label`] = r.label || ""; v[`aturcara.${i}.time`] = r.time || ""; });
  (d.contacts || []).forEach((r, i) => { v[`contacts.${i}.name`] = r.name || ""; v[`contacts.${i}.role`] = r.role || ""; });
  const a = ayatFor(d.ayat || {}, lang);
  v["ayat.ref"] = a.ref; v["ayat.arabic"] = a.arabic; v["ayat.malay"] = a.malay;
  v["dressCode.note"] = d.dressCode?.note || "";
  v["duitnow.accountName"] = d.duitnow?.accountName || "";
  return v;
}

/** A field's value for an element's data-f. A name in capitals ("FIRST.SHORT") is that field written in capitals. */
function valueFor(values, raw) {
  const upper = raw !== raw.toLowerCase() && raw === raw.toUpperCase();
  if (!upper) return values[raw] ?? "";
  const key = Object.keys(values).find((k) => k.toUpperCase() === raw);
  return (key ? values[key] : "").toUpperCase();
}

// The plain card's programme icons (src/components/sections/Programme.astro), for designs that are not of the paper family.
const PLAIN_ICONS = {
  makan: '<path d="M6 3v8a2 2 0 0 0 2 2v8M10 3v8a2 2 0 0 1-2 2M18 21V3c-2.2 1.2-3.5 4-3.5 7.5 0 1.6.9 2.5 2 2.5h1.5" />',
  pengantin: '<circle cx="9" cy="14" r="5" /><circle cx="15" cy="14" r="5" /><path d="m10.5 5.5 1.5-2 1.5 2-1.5 2Z" />',
  bersurai: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z" /><path d="M16 4.5v2M15 5.5h2M19.5 8.5v1.6M18.7 9.3h1.6" />',
  akad: '<path d="M7 4h10v16H7z" /><path d="M10 8h4M10 12h4M10 16h2" />',
  doa: '<path d="M8 20v-6l-3-3 3-7h2l-1 6 3 3v7M16 20v-6l3-3-3-7h-2l1 6-3 3v7" />',
  jam: '<circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" />'
};
PLAIN_ICONS.tetamu = '<circle cx="9" cy="8" r="3" /><circle cx="16" cy="9" r="2.5" /><path d="M3.5 19c.6-3.4 2.8-5.5 5.5-5.5s4.9 2.1 5.5 5.5M14.5 13.7c.5-.2 1-.2 1.5-.2 2.3 0 4 1.8 4.5 4.5" />';
const tlArt = (row) => (row.icon === "jam" && /tetamu|guest|ketibaan/i.test(row.label || "") && !/pengantin|couple/i.test(row.label || "") ? "tetamu" : row.icon || "jam");

// A part the customer can switch off, and how the page marks it.
const SECTIONS = {
  mempelai: ".section-card.mempelai", countdown: ".section-card.countdown", programme: ".section-card.programme", doa: ".section-card.doa",
  rsvp: ".section-card.rsvp-summary", wishes: ".section-card.wishes", ayat: ".section-card.ayat", dressCode: ".section-card.dresscode",
  gifts: ".section-card.gifts", gallery: ".section-card.gallery", portraits: "#couple.section-card"
};

// Where a field without a place of its own on the card is shown.
const SECTION_FOR = [
  [/^host\.wording\.title/, "#home"],
  [/^host\.wording\.(calendar|chinese|tamil)/, ".section-card.details"],
  [/^host\.wording/, ".section-card.invitation"],
  [/^date|^venue\.(name|maps|waze)/, "#details, .section-card.details"],
  [/^venue\.art/, ".section-card.venue, #venue"],
  [/^aturcara/, "#programme"],
  [/^ayat/, "#ayat"],
  [/^dressCode/, "#dressCode"],
  [/^couple\.face|^host\.parents/, "#mempelai, .section-card.mempelai"],
  [/^rsvp/, "#rsvpSummary"],
  [/^portrait/, "#couple"],
  [/^gallery/, "#gallery"],
  [/^couple\.bride\.parentsHtml/, ".mempelai-bride"],
  [/^couple\.groom\.parentsHtml/, ".mempelai-groom"],
  [/^couple|^palette|^theme/, "#home"]
];

/**
 * designLive(index) -> { node, has(theme, lang), update({ theme, lang, draft, features, changedPath }) }
 * index: a Set of "<theme>-<lang>" sample sites. `has` says whether the design has one (the caller falls back to the drawn preview when not).
 */
export function designLive(index) {
  const frame = h("iframe", { class: "cd-frame", title: t("Pratonton langsung dalam rekaan"), tabindex: "-1" });
  const node = h("div", { class: "dl" }, frame);
  let src = "", ready = false, last = null, opened = false, followTimer = 0, followed = "";
  let page = null;   // what was read from the loaded sample: its rows, its texts outside any field, its dress-code tiles
  const qrSrc = new Map();
  const siteFor = (theme, lang) => (index.has(`${theme}-${lang}`) ? `${theme}-${lang}` : index.has(`${theme}-ms`) ? `${theme}-ms` : "");

  frame.addEventListener("load", () => {
    ready = false;
    const doc = frame.contentDocument;
    if (!doc?.body) return;
    doc.documentElement.style.scrollbarWidth = "none";
    const style = doc.createElement("style");
    style.textContent = "wk-f{display:inline}.wk-hide{display:none!important}";
    // The C6 guest opening draws the names after the seal is tapped. Show them
    // immediately in the editor, including on devices with reduced motion.
    if (last?.theme === "cute-ribbon-stripes") style.textContent += `
      html[data-ceremony] .front-opening .front-names .front-name { clip-path:none }
      html[data-ceremony] .front-opening .front-names .front-amp { opacity:1 }
    `;
    doc.head.append(style);
    // Only public samples use the demo recording. Editing a field can open this frame automatically.
    const audio = doc.getElementById("bgAudio");
    if (audio) {
      audio.pause();
      audio.replaceChildren();
    }
    // The music button shows whether the card has music. It plays nothing here, so it cannot be pressed.
    const music = doc.getElementById("musicNavButton");
    if (music) {
      music.style.pointerEvents = "none";
      music.tabIndex = -1;
      music.setAttribute("aria-hidden", "true");
    }
    page = readPage(doc);
    page.wordingDefaults = {
      salam:doc.querySelector(".invitation .salam")?.textContent || "",
      invite:doc.querySelector(".invitation .invite-copy")?.innerHTML || "",
      honorifics:doc.querySelector(".invitation .honorifics")?.innerHTML || "",
      thanks:doc.querySelector(".thanks-copy")?.textContent || ""
    };
    ready = true; opened = false;
    apply();
  });

  /** The sample as loaded: the rows of each list (an element per row), the texts outside any field (for the date), the dress-code tiles. */
  function readPage(doc) {
    const rows = {};
    for (const list of ["aturcara", "contacts"]) {
      const byIndex = new Map();
      for (const el of doc.querySelectorAll(`[data-f^="${list}."]`)) {
        const i = Number(el.dataset.f.split(".")[1]);
        if (!byIndex.has(i)) byIndex.set(i, []);
        byIndex.get(i).push(el);
      }
      // a row is the biggest element around a row's fields that holds no other row's fields; rows in two places (a page and a panel) stay apart
      const groups = [];
      for (const [i, els] of [...byIndex.entries()].sort((a, b) => a[0] - b[0])) {
        const others = [...byIndex.entries()].filter(([j]) => j !== i).flatMap(([, e]) => e);
        for (const el of els) {
          let row = el;
          while (row.parentElement && row.parentElement !== doc.body && !others.some((o) => row.parentElement.contains(o))) row = row.parentElement;
          let g = groups.find((x) => x.parent === row.parentElement);
          if (!g) groups.push(g = { parent: row.parentElement, rows: [] });
          if (!g.rows.some((r) => r.el === row)) g.rows.push({ i, el: row });
        }
      }
      for (const g of groups) { g.rows.sort((a, b) => a.i - b.i); g.proto = g.rows[g.rows.length - 1]?.el.cloneNode(true); g.made = []; }
      rows[list] = groups.filter((g) => g.parent && g.rows.length);
    }
    const texts = [];
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest("script,style,noscript,[data-f],.cal-grid") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.data.trim()) texts.push([n, n.data]);
    const dress = doc.querySelector("#dressCode .swatches, #dressCode .dresscode-grid");
    return { rows, texts, dress, dressProto: dress?.firstElementChild?.cloneNode(true) || null, faces: {} };
  }

  /** Sets a list's rows to the customer's count: rows the design has are shown or hidden, more are cloned from its last row. */
  function setRows(doc, list, items) {
    for (const g of page.rows[list] || []) {
      const have = g.rows.length;
      g.rows.forEach((r, k) => r.el.classList.toggle("wk-hide", k >= items.length));
      while (g.made.length < Math.max(0, items.length - have)) {
        const k = have + g.made.length;
        const el = g.proto.cloneNode(true);
        el.querySelectorAll("[data-f]").forEach((f) => { f.dataset.f = f.dataset.f.replace(/^(\w+)\.\d+\./, `$1.${k}.`); });
        (g.made[g.made.length - 1] || g.rows[have - 1].el).after(el);
        g.made.push(el);
      }
      g.made.forEach((el, k) => el.classList.toggle("wk-hide", have + k >= items.length));
      if (list !== "aturcara") continue;
      [...g.rows.map((r) => r.el), ...g.made].forEach((el, k) => {
        const row = items[k];
        if (!row) return;
        const paper = el.querySelector("svg.tl-icon");
        if (paper) {
          if (paper.dataset.icon !== tlArt(row)) {
            const tmp = doc.createElement("div");
            tmp.innerHTML = timelineIcon(tlArt(row)) || timelineIcon("jam") || "";
            const next = tmp.firstElementChild;
            if (next) { next.dataset.icon = tlArt(row); paper.replaceWith(next); }
          }
        } else {
          const plain = el.querySelector(".timeline-icon svg");
          if (plain && plain.dataset.icon !== row.icon) { plain.innerHTML = PLAIN_ICONS[row.icon] || PLAIN_ICONS.jam; plain.dataset.icon = row.icon; }
        }
      });
    }
  }

  function qrFor(url) {
    if (!/^https?:\/\/\S+\.\S+/.test(url || "")) return "";
    if (qrSrc.has(url)) return qrSrc.get(url);
    qrSrc.set(url, "");
    QRCode.toDataURL(url, { margin: 4, width: 384 }).then((d) => { qrSrc.set(url, d); apply(); }).catch(() => {});
    return "";
  }

  /** Opens the invitation if its envelope is still closed; returns how long its opening takes (0 when already open). */
  function open(doc) {
    if (opened) return 0;
    opened = true;
    const gate = doc.getElementById("opening");
    if (!gate || gate.hidden || getComputedStyle(gate).display === "none") return 0;
    doc.getElementById("openInvite")?.click();
    return 1600;
  }

  // The sample site captures a fixed limit when it starts. Keep its stepper in sync with the draft.
  function updateGuests(doc, max, lang) {
    const field = doc.getElementById("guestsField");
    const input = field?.querySelector('[name="guests"]');
    if (!input) return;
    const limit = Math.min(10, Math.max(1, Math.floor(Number(max) || 2)));
    const label = field.querySelector(".rsvp-stepper-text small");
    if (label) label.textContent = lang==="zh" ? `最多 ${limit} 位（包括您）` : lang==="ta" ? `உங்களையும் சேர்த்து அதிகபட்சம் ${limit} பேர்` : lang === "en" ? `Max. ${limit}, including you` : `Maksimum ${limit} orang termasuk anda`;
    if (input.tagName === "SELECT") {
      const selected = Number(input.value) || 1;
      input.replaceChildren(...Array.from({ length: limit }, (_, i) => new Option(String(i + 1), String(i + 1))));
      input.value = String(Math.min(selected, limit));
      return;
    }
    input.max = String(limit);
    const sync = () => {
      const n = Math.min(Number(input.max), Math.max(1, Number(input.value) || 1));
      input.value = String(n);
      field.querySelectorAll("[data-step]").forEach((b) => {
        b.disabled = Number(b.dataset.step) < 0 ? n <= 1 : n >= Number(input.max);
      });
    };
    sync();
    if (page.stepper) return;
    page.stepper = true;
    field.addEventListener("click", (event) => {
      const button = event.target.closest("[data-step]");
      if (!button) return;
      event.stopImmediatePropagation();
      input.value = String(Number(input.value) + Number(button.dataset.step));
      sync();
    }, true);
    input.form?.addEventListener("change", sync);
    input.form?.addEventListener("reset", () => setTimeout(sync));
  }

  function updateContacts(doc, rows) {
    doc.querySelectorAll("#contactPanel .contact-card").forEach((el, i) => {
      const phone = rows[i]?.phone || "";
      const number = phone.replace(/\D/g, "").replace(/^0/, "60");
      const tel = el.querySelector("span");
      if (tel) tel.textContent = phone;
      el.querySelectorAll("a").forEach((a) => {
        if (number) a.href = a.classList.contains("primary-button") ? `https://wa.me/${number}` : `tel:+${number}`;
        else a.removeAttribute("href");
      });
    });
    const list = doc.querySelector("#contactPanel .contact-list");
    if (list && !page.emptyContacts) {
      page.emptyContacts = doc.createElement("p");
      page.emptyContacts.textContent = t("Tambah nama dan nombor telefon untuk dipaparkan di sini.");
      list.after(page.emptyContacts);
    }
    if (page.emptyContacts) page.emptyContacts.hidden = rows.length > 0;
  }

  function updatePhotos(doc, portraits, gallery, couple) {
    for (const who of ["groom", "bride"]) {
      const img = doc.querySelector(`#couple .portrait-${who} img`);
      if (!img) continue;
      img.closest("figure")?.classList.toggle("wk-hide", !portraits[who]);
      img.alt = couple?.[who]?.short || "";
      img.loading = "eager";
      if (!portraits[who]) { img.removeAttribute("src"); img.removeAttribute("data-lightbox"); }
      else {
        img.dataset.lightbox = "portrait";
        if (img.getAttribute("src") !== portraits[who]) img.src = portraits[who];
      }
    }
    // Keep the theme's viewport, controls and lightbox. Only the slides change.
    const track = doc.querySelector("#gallery [data-carousel-track]");
    if (!track) return;
    const key = JSON.stringify(gallery.map((photo) => photo.src));
    if (key !== page.galleryKey) {
      page.galleryKey = key;
      track.replaceChildren(...gallery.map((photo) => {
        const slide = doc.createElement("figure");
        slide.className = "carousel-slide";
        const img = doc.createElement("img");
        img.dataset.lightbox = "gallery";
        img.loading = "lazy";
        img.decoding = "async";
        if (photo.width && photo.height) {
          img.width = photo.width;
          img.height = photo.height;
        }
        img.src = photo.src;
        slide.append(img);
        return slide;
      }));
    }
    // Caption edits should not restart autoplay or move the current slide.
    gallery.forEach((photo, i) => {
      const img = track.children[i].firstElementChild;
      if (img.alt !== photo.alt) img.alt = photo.alt;
    });
  }

  function apply() {
    if (!ready || !last || !page) return;
    const doc = frame.contentDocument;
    if (!doc || !doc.documentElement || !doc.body || !doc.getElementById("card")) return;   // the next design is still loading
    const { theme, lang, draft, features = {}, changedPath } = last;
    let sample, mine;
    try {
      sample = completeDraft(structuredClone(sampleFor(theme, lang)), { slug: "contoh", lang });
      mine = completeDraft(structuredClone(draft || {}), { slug: "contoh", lang });
    } catch (e) { console.warn("live preview", e); return; }

    // the lists first (new rows bring new fields), then every field
    setRows(doc, "aturcara", mine.aturcara || []);
    setRows(doc, "contacts", mine.contacts || []);
    const values = fieldValues(mine, lang);
    for (const el of doc.querySelectorAll("[data-f]")) {
      const v = valueFor(values, el.dataset.f);
      if (el.textContent !== v) el.textContent = v;
    }

    // Each doodle has its own parents and relationship line.
    for (const who of ["groom", "bride"]) {
      const lines = htmlToLines(mine.couple?.[who]?.parentsHtml || "");
      for (const sec of doc.querySelectorAll(`.mempelai-${who}`)) {
        const box = sec.querySelector(".mempelai-parents");
        if (box) { const html = lines.map((l, i) => escHtml(i && !/^&/.test(l) ? `& ${l}` : l)).join("<br>"); if (box.innerHTML !== html) box.innerHTML = html; }
        sec.querySelector(".mempelai-role")?.toggleAttribute("hidden", !lines.length);
      }
    }

    // the music button and the width of the bar's other buttons, as on a card built with or without music
    const music = doc.getElementById("musicNavButton"), nav = music?.closest(".bottom-nav");
    if (nav) {
      music.classList.toggle("wk-hide", features.music !== true);
      nav.style.setProperty("--nav-count", nav.querySelectorAll("button:not(.wk-hide)").length);
    }

    // the date, in each form the card prints it
    const da = dateForms(sample, lang), db = dateForms(mine, lang);
    const pairs = new Map(), whole = new Map();
    for (const k of Object.keys(da)) if (k in db && da[k] !== db[k]) (WHOLE_ONLY.has(k) ? whole : pairs).set(da[k], db[k]);
    const keys = [...pairs.keys()].sort((x, y) => y.length - x.length);
    const re = keys.length ? new RegExp(keys.map(esc).join("|"), "g") : null;
    for (const [n, orig] of page.texts) {
      const trimmed = orig.trim();
      const next = whole.has(trimmed) ? orig.replace(trimmed, whole.get(trimmed)) : re ? orig.replace(re, (m) => pairs.get(m)) : orig;
      if (n.data !== next) n.data = next;
    }
    // the month calendar is drawn again for the customer's month (its cells are plain numbers: swapping texts would misplace them)
    try {
      const when = partsIn(mine.date.start, mine.date.timeZone || TZ), mon = MONTHS[lang][when.m - 1];
      doc.querySelectorAll(".month-cal").forEach((cal) => drawMonth(cal, when, `${mon} ${when.y}: ${when.d} ${mon}`));
    } catch { /* no date yet */ }

    // the location QR codes, from the customer's own links (the design's own while a link is not there yet)
    for (const img of doc.querySelectorAll("img")) {
      if (!(img.dataset.orig || /\/event\/qr\//.test(img.getAttribute("src") || "") || /QR.*(Google Maps|Waze)|(Google Maps|Waze).*QR/i.test(img.alt))) continue;
      img.dataset.orig ||= img.getAttribute("src");
      img.dataset.kind ||= /waze/i.test(img.alt + img.dataset.orig.slice(0, 200)) ? "waze" : "maps";
      const url = mine.venue?.[img.dataset.kind] || "";
      const want = (url && url !== sample.venue?.[img.dataset.kind] && qrFor(url)) || img.dataset.orig;
      if (img.getAttribute("src") !== want) { img.loading = "eager"; img.src = want; }
    }

    // the palette: every palette's CSS is in the page, keyed by html[data-palette]
    const palette = draft?.palette || "classic";
    if (doc.documentElement.dataset.palette !== palette) doc.documentElement.dataset.palette = palette;

    // doodle faces (paper designs): the customer's pick, else the design's own
    for (const who of ["groom", "bride"]) {
      const id = draft?.couple?.face?.[who] || "";
      for (const box of doc.querySelectorAll(`.mempelai-${who} .face-frame`)) {
        box.dataset.own ??= box.innerHTML;
        if (box.dataset.face === id && box.dataset.tone===(mine.couple?.faceTone?.[who] || "paper")) continue;
        box.innerHTML = id ? doodleFace(id, who === "groom" ? t("Pengantin lelaki") : t("Pengantin perempuan"), true,mine.couple?.faceTone?.[who]) : box.dataset.own;
        box.dataset.face = id;
        box.dataset.tone=mine.couple?.faceTone?.[who] || "paper";
        const skin={light:"#f4d4bd",medium:"#bd8b68",deep:"#77513c"}[box.dataset.tone];
        const svg=box.querySelector("svg");
        if(skin) svg?.style.setProperty("--face-skin",skin);
        else svg?.style.removeProperty("--face-skin");
      }
    }

    for (const wrap of doc.querySelectorAll(".venue-art-wrap")) {
      const kind = venueArtFor(mine.venue || {});
      if (wrap.dataset.kind === kind) continue;
      const label = VENUE_ARTS.find((a) => a.id === kind);
      wrap.innerHTML = kind ? venueArt(kind, lang === "en" ? label?.labelEn : label?.label) : "";
      for (const cls of [...wrap.classList]) {
        if (cls.startsWith("venue-") && cls !== "venue-art-wrap") wrap.classList.remove(cls);
      }
      if (kind) wrap.classList.add(`venue-${kind}`);
      wrap.classList.toggle("wk-hide", !kind);
      wrap.dataset.kind = kind;
    }

    // the dress-code colours, in the design's own tiles (paint dabs on paper designs, cards on the others)
    if (page.dress && page.dressProto) {
      const colors = (mine.dressCode?.colors || []).filter((c) => c.hex || c.label);
      const sig = JSON.stringify(colors);
      if (page.dress.dataset.sig !== sig) {
        page.dress.dataset.sig = sig;
        page.dress.replaceChildren(...colors.map((c) => {
          const tile = page.dressProto.cloneNode(true);
          const cap = tile.querySelector(".dresscode-title") || tile.querySelector("figcaption");
          if (cap) cap.textContent = c.label || "";
          if (c.hex) {
            tile.querySelector("span[style*='--dab']")?.style.setProperty("--dab", c.hex);
            tile.style.setProperty("--dress", c.hex);
            tile.querySelectorAll("svg").forEach((s) => { s.style.color = c.hex; });
          }
          return tile;
        }));
      }
    }

    const wording = resolveWording(mine, lang);
    if (wording) {
      const put = (selector, value) => doc.querySelectorAll(selector).forEach(el => {
        el.textContent = value;
        el.style.whiteSpace = "pre-line";
        el.classList.toggle("wk-hide", !value);
      });
      if (mine.host?.wording?.calendar) doc.documentElement.dataset.ceremony = wording.religious ? "islamic" : "general";
      put(".front-kicker:not(.front-curve), .front-curve.front-kicker textPath, .front-curve.front-kicker .sr-only", wording.title);
      let title = doc.querySelector(".invitation-title");
      if (!title && mine.host?.wording?.calendar) {
        title=doc.createElement("p");title.className="invitation-title";title.dir="auto";
        doc.querySelector(".invitation .couple-full-names")?.before(title);
      }
      put(".invitation-title",wording.title);
      for (const who of ["groom","bride"]) {
        const section=doc.querySelector(".mempelai-"+who+" .mempelai-card");
        if (!section) continue;
        let line=section.querySelector(".mempelai-alternate");
        if (!line) {
          line=doc.createElement("p");line.className="mempelai-alternate";line.dir="auto";
          section.querySelector(".mempelai-name")?.after(line);
        }
        line.textContent=wording.version===2 ? "" : mine.host?.wording?.[who+"Alternate"] || "";
        line.hidden=!line.textContent;
      }
      put(".invitation .salam",wording.greeting);
      put(".invitation .parents",wording.hosts);
      const [invite, relation] = doc.querySelectorAll(".invitation .invite-copy");
      if (invite) { invite.textContent = wording.invitation; invite.style.whiteSpace="pre-line"; }
      relation?.classList.add("wk-hide");
      doc.querySelector(".invitation .honorifics")?.classList.add("wk-hide");
      doc.querySelector(".invitation .bismillah")?.classList.toggle("wk-hide", !wording.bismillah);
      let alternate = doc.querySelector(".invitation .alternate");
      if (!alternate) {
        alternate = doc.createElement("p");
        alternate.className = "alternate";
        alternate.dir = "auto";
        doc.querySelector(".invitation .couple-full-names")?.after(alternate);
      }
      put(".invitation .alternate",wording.alternate);
      const secondary = wording.secondary ? (lang==="zh"?"对应 ":lang==="ta"?"இணையான நாள் ":lang==="en"?"corresponding to ":"bersamaan ")+wording.secondary : "";
      put(".details-hijri",secondary);
      put(".invite-date",[db.long,secondary].filter(Boolean).join("\n"));
      put(".thanks-copy",wording.thanks);
      if(wording.version===2){
        put(".invitation-title","");
        put(".invitation .alternate","");
        const parents=doc.querySelector(".invitation .parents");
        if(parents) {
          parents.replaceChildren(...invitingHosts(mine).map(name=>{
            const span=doc.createElement("span");span.textContent=name;return span;
          }));
          parents.classList.toggle("wk-hide",!parents.childElementCount);
        }
        const [copy,relation]=doc.querySelectorAll(".invitation .invite-copy");
        if(copy){
          if(wording.religious){copy.innerHTML=page.wordingDefaults.invite;}
          else {copy.textContent=wording.invitation;}
          copy.classList.remove("wk-hide");
        }
        if(relation){relation.style.whiteSpace="pre-line";relation.textContent=wording.relation;relation.classList.remove("wk-hide");}
        const honorifics=doc.querySelector(".invitation .honorifics");
        if(honorifics){honorifics.innerHTML=page.wordingDefaults.honorifics;honorifics.classList.remove("wk-hide");}
        if(wording.religious){
          put(".invitation .salam",page.wordingDefaults.salam);
          put(".thanks-copy",page.wordingDefaults.thanks);
        }
        let symbol=doc.querySelector(".invitation .ceremony-symbol");
        if(!symbol){
          symbol=doc.createElement("p");
          doc.querySelector(".invitation .bismillah")?.after(symbol);
        }
        symbol.className="ceremony-symbol"+(wording.symbolLang==="ta"?" tamil":"");
        symbol.textContent=wording.symbol || "";
        symbol.lang=wording.symbolLang || lang;
        symbol.hidden=wording.religious;
      }
      doc.querySelectorAll(".rsvp-thanks-no").forEach(el=>{
        el.dataset.originalText ??= el.textContent;
        el.textContent = wording.religious ? el.dataset.originalText : lang==="zh" ? "谢谢您告知我们。" : lang==="ta" ? "தகவல் தெரிவித்தமைக்கு நன்றி." : lang==="en"
          ? "Thank you for letting us know." : "Terima kasih kerana memaklumkan kepada kami.";
      });
      doc.querySelectorAll("#giftPanel .panel-sub, .gift-intro").forEach(el=>{
        el.dataset.originalIntro ??= el.textContent;
        el.textContent = wording.religious ? el.dataset.originalIntro : lang==="zh" ? "您的出席是最好的礼物。" : lang==="ta" ? "உங்கள் வருகையே சிறந்த பரிசு." : lang==="en"
          ? "Your presence is the best gift." : "Kehadiran anda amat bermakna buat kami.";
      });
    }
    for(const [i,key,fallback] of [[0,"men",["kemeja","sut","melayu"]],[1,"women",["kurung","gaun","kebaya"]]]){
      const row=doc.querySelectorAll(".dresscode .wardrobe-row")[i];
      if(row) row.innerHTML=(mine.dressCode?.[key] || fallback).map(id=>"<figure>"+garment(id,GARMENTS.find(g=>g.id===id)?.[lang] || id)+"</figure>").join("");
    }
    // parts switched off (or with nothing in them yet) are not on the card
    for (const [key, sel] of Object.entries(SECTIONS)) {
      let off = features[key] === false || (!mine.host?.wording?.calendar && wording?.religious === false && ["ayat","doa"].includes(key));
      if (key === "gifts") off = features.gifts === false && features.duitnow === false;
      if (key === "dressCode") off = features.dressCode === false || !(mine.dressCode?.colors || []).length;
      if (key === "gallery") off ||= !last.gallery?.length;
      if (key === "portraits") off ||= !(last.portraits?.groom || last.portraits?.bride);
      if (key === "programme") off = features.programme === false;
      doc.querySelectorAll(sel).forEach((s) => s.classList.toggle("wk-hide", off));
    }
    // The sample keeps both layouts so switching the sign on and off works without reloading.
    for (const section of doc.querySelectorAll("#venue, #venueSign")) {
      section.style.display = (section.id === "venueSign") === !!features.venueSign ? "" : "none";
    }

    updateContacts(doc, mine.contacts || []);
    updateGuests(doc, draft?.rsvp?.maxGuests, lang);
    updatePhotos(doc, last.portraits || {}, last.gallery || [], mine.couple);
    doc.defaultView?.dispatchEvent(new Event("warkah:preview-updated"));
    if (changedPath) follow(doc, changedPath, mine);
    else { clearTimeout(followTimer); closePreviewPanel(doc); }
  }

  function closePreviewPanel(doc) {
    if (!page.panel) return;
    if (!page.panel.hidden) page.panel.querySelector(".panel-close")?.click();
    page.panel = null;
  }

  /** Brings the field being edited into view, only when none of its places on the card is in sight; pages land whole, never half. */
  function follow(doc, path, mine) {
    const wait = open(doc);   // > 0: the envelope was just opened, the card is not visible until its opening finishes
    const fresh = path !== followed;
    followed = path;
    const firstWho = mine.couple?.first === "bride" ? "bride" : "groom";
    const alias = path.replace(/^couple\.(groom|bride)\./, (_m, who) => `${who === firstWho ? "first" : "second"}.`);
    const matches = (f) => { const p = f.toLowerCase(); return [path, alias].some((x) => { const q = x.toLowerCase(); return p === q || p.startsWith(q + ".") || p.startsWith(q + "#") || p.startsWith(q + "!"); }); };
    const findTargets = () => {
      const fields = [...doc.querySelectorAll("[data-f]")].filter((el) => matches(el.dataset.f) && seen(el));
      if (fields.length) return fields;
      const sel = SECTION_FOR.find(([re]) => re.test(path))?.[1];
      const sec = sel && [...doc.querySelectorAll(sel)].find(seen);
      return sec ? [sec] : [];
    };
    const go = (instant) => {
      if (doc !== frame.contentDocument) return;
      const panelId = /^contacts/.test(path) ? "contactPanel" : /^rsvp/.test(path) ? "rsvpPanel" : "";
      if (panelId) {
        const panel = doc.getElementById(panelId);
        if (panel?.hidden) {
          const active = document.activeElement;
          const trigger = doc.querySelector(`[data-panel="${panelId}"]:not([data-page])`) || doc.querySelector(`[data-panel="${panelId}"]`);
          trigger?.click();
          if (active !== frame && document.activeElement === frame) active?.focus({ preventScroll: true });
        }
        page.panel = panel;
        return;
      }
      closePreviewPanel(doc);
      const targets = findTargets();
      if (!targets.length) return;
      const H = frame.contentWindow.innerHeight;
      const inSight = targets.some((el) => { const r = el.getBoundingClientRect(); return r.bottom > 24 && r.top < H - 24; });
      if (inSight && !(fresh && instant)) return;
      scrollToPage(doc, targets[0], instant);
    };
    clearTimeout(followTimer);   // one scroll when typing pauses: overlapping smooth scrolls fight the card's page snapping
    if (!wait && !doc.body.classList.contains("card-closed") && !doc.getElementById("card")?.classList.contains("is-locked")) { followTimer = setTimeout(() => go(false), 260); return; }
    // the card scrolls (and can be measured) only once its opening has finished, which differs by design: wait for it, up to 6 s
    const started = Date.now();
    const whenOpen = () => {
      const opening = doc.getElementById("opening");
      const locked = doc.body.classList.contains("card-closed") || doc.getElementById("card")?.classList.contains("is-locked") || (opening && !opening.hidden);
      if (locked && Date.now() - started < 6000) { followTimer = setTimeout(whenOpen, 150); return; }
      go(true);
    };
    followTimer = setTimeout(whenOpen, 150);
  }

  /** Scrolls the card's own scrolling area so the page holding `el` starts at the top (or `el` sits in a page taller than the screen). */
  function scrollToPage(doc, el, instant) {
    const win = frame.contentWindow;
    let box = el.parentElement;
    while (box && box !== doc.body && !(/(auto|scroll)/.test(win.getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight + 4)) box = box.parentElement;
    const scroller = box && box !== doc.body ? box : doc.scrollingElement;
    let pageEl = el;
    while (pageEl.parentElement && pageEl.parentElement !== scroller && pageEl.parentElement !== doc.body) pageEl = pageEl.parentElement;
    const top0 = scroller === doc.scrollingElement ? 0 : scroller.getBoundingClientRect().top;
    const pr = pageEl.getBoundingClientRect(), er = el.getBoundingClientRect();
    let top = scroller.scrollTop + pr.top - top0;
    if (pr.height > scroller.clientHeight + 8 && er.bottom - pr.top > scroller.clientHeight - 40) top += Math.min(pr.height - scroller.clientHeight, er.top - pr.top - scroller.clientHeight / 3);
    scroller.scrollTo({ top: Math.max(0, top), behavior: instant ? "auto" : "smooth" });
    if (scroller !== doc.scrollingElement) doc.scrollingElement?.scrollTo(0, 0);
  }

  /** Whether an element is part of the card a guest sees (not the closed envelope, a panel, a hidden part or text for screen readers). */
  function seen(el) {
    const doc = el.ownerDocument;
    const card = doc.querySelector("article.card") || doc.querySelector("main");
    if (!card?.contains(el) || el.closest("#opening, .visually-hidden, .sr-only, [hidden], dialog, .wk-hide, .bottom-panel")) return false;
    const r = el.getBoundingClientRect();
    return r.width > 4 && r.height > 4;
  }

  return {
    node,
    has: (theme, lang) => !!siteFor(theme, lang),
    update(state) {
      last = state;
      const site = siteFor(state.theme, state.lang);
      // the bride's and groom's figures on designs that draw them: the page swaps them from its address
      const models = new URLSearchParams();
      if (state.draft?.couple?.model?.groom) models.set("groom", state.draft.couple.model.groom);
      if (state.draft?.couple?.model?.bride) models.set("bride", state.draft.couple.model.bride);
      const next = site ? `/preview/${site}/${[...models.keys()].length ? `?${models}` : ""}` : "";
      if (next !== src) { src = next; ready = false; page = null; frame.src = next || "about:blank"; return; }
      apply();
    }
  };
}
