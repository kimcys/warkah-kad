// Panduan & alat (guides and tools): the pages under /panduan and the section that points to them on the home page. The same file in
// Warkah Kad and Warkah Kenang (src/lib/guides-kit.js in both: change them together). Each site keeps its own list of guides
// (src/lib/guides-content.js), its own header and footer, and its own routes; this file only lays the pages out and runs the tools.
//
// A guide: { slug, pic, tool?, ms: { title, short, description, lead, sections: [{ h, b: [blocks] }], cta? }, en: { …the same } }
// Blocks: ["p", text]  ["ul", [items]]  ["ol", [items]]  ["tpl", text, note?] (a template with a copy button)  ["tip", text]
//         ["wishes", [texts]] (short lines, each with its own copy button)  ["go", label, href] (a link to another page of the site)
//         ["node", () => element] (anything else the site draws itself)
// Every text is written out in both languages in the content file, so nothing here goes through the site's dictionary.
import { h, icon, toast } from "./dom.js";
import { getLang } from "./i18n.js";

export const lang = () => (getLang() === "en" ? "en" : "ms");
/** Two texts written side by side: the one for the language on screen. */
export const tr = (ms, en) => (lang() === "en" ? en : ms);
export const inLang = (item) => item[lang()];
export const GUIDES_PATH = "/panduan";
export const guidePath = (item) => `${GUIDES_PATH}/${item.slug}`;

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A link that stays in the app (pushState) but is still a real link: new tab, copy address and keyboard all work. */
export function appLink(go, href, props = {}, ...kids) {
  return h("a", { href, ...props, onclick: (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
    if (new URL(href, location.href).origin !== location.origin) return;
    e.preventDefault(); go(href);
  } }, ...kids);
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); }
  catch {
    const area = h("textarea", { class: "gd-offscreen", readonly: true }); area.value = text;
    document.body.append(area); area.select();
    try { document.execCommand("copy"); } finally { area.remove(); }
  }
  toast(tr("Disalin", "Copied"));
}
/** A small "Salin" button; `text` is read when it is pressed, so it always copies what is on screen. */
export function copyButton(text, label = tr("Salin", "Copy"), cls = "gd-copy") {
  return h("button", { type: "button", class: cls, onclick: () => copyText(typeof text === "function" ? text() : text) }, icon("copy"), h("span", { class: "gd-copy-label" }, label));
}

/**
 * Dovi, the Warkah dove: a still picture first, the moving one only once Dovi is close to the screen (and never with reduced
 * motion), so the page does not wait for the animation.
 */
export function dovi(still, moving, alt = "") {
  const img = h("img", { class: "gd-dovi", src: still, alt, width: 400, height: 400, loading: "lazy", decoding: "async", draggable: "false" });
  if (moving && !reduced() && typeof IntersectionObserver === "function") {
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const next = new Image();
      next.onload = () => { if (img.isConnected) img.src = moving; };
      next.src = moving;
    }, { rootMargin: "200px" });
    requestAnimationFrame(() => io.observe(img));
  }
  return img;
}

/* ---------- cards, the list page and the home-page section ---------- */

const kindLabel = (item) => (item.tool ? tr("Alat", "Tool") : tr("Panduan", "Guide"));

export function guideCard(go, item) {
  const d = inLang(item);
  return appLink(go, guidePath(item), { class: `gd-card${item.tool ? " is-tool" : ""}` },
    h("span", { class: "gd-card-pic" }, h("img", { src: item.pic, alt: "", width: 220, height: 220, loading: "lazy", decoding: "async" })),
    h("span", { class: "gd-kind" }, item.tool ? icon("edit") : icon("check"), kindLabel(item)),
    h("strong", { class: "gd-card-title" }, d.title),
    h("span", { class: "gd-card-text" }, d.short),
    h("span", { class: "gd-more" }, item.tool ? tr("Cuba alat", "Try the tool") : tr("Baca panduan", "Read the guide"), icon("arrow")));
}

/** The home page's "Panduan & alat" section: Dovi reading, a heading, the cards, a link to the full list. */
export function guidesTeaser({ go, items, mascot, sectionClass = "", id = "panduan" }) {
  return h("section", { class: `gd-teaser ${sectionClass}`, id, "aria-labelledby": `${id}-title` },
    h("div", { class: "gd-teaser-head" },
      h("div", {},
        h("p", { class: "gd-eyebrow" }, tr("Panduan & alat", "Guides & tools")),
        h("h2", { id: `${id}-title` }, tr("Rancang dengan lebih tenang.", "Plan with a calmer mind.")),
        h("p", { class: "gd-lede" }, tr("Alat percuma dan panduan ringkas, ditulis untuk majlis di Malaysia. Tiada pendaftaran.", "Free tools and short guides, written for events in Malaysia. No sign-up."))),
      mascot ? dovi(mascot.still, mascot.moving) : null),
    h("div", { class: "gd-grid" }, ...items.map((item) => guideCard(go, item))),
    appLink(go, GUIDES_PATH, { class: "gd-all" }, tr("Lihat semua panduan", "See all guides"), icon("arrow")));
}

/** /panduan: the tools first, then the guides. */
export function guideIndex({ go, items, mascot }) {
  const tools = items.filter((x) => x.tool), guides = items.filter((x) => !x.tool);
  const group = (title, list) => list.length ? h("section", { class: "gd-group" }, h("h2", {}, title), h("div", { class: "gd-grid" }, ...list.map((item) => guideCard(go, item)))) : null;
  return h("div", { class: "gd gd-index" },
    h("header", { class: "gd-index-head" },
      h("div", {},
        h("p", { class: "gd-eyebrow" }, tr("Panduan & alat", "Guides & tools")),
        h("h1", {}, tr("Rancang dengan lebih tenang.", "Plan with a calmer mind.")),
        h("p", { class: "gd-lede" }, tr("Alat percuma yang terus berfungsi di halaman ini, dan panduan ringkas untuk majlis anda. Tiada pendaftaran, tiada iklan.", "Free tools that work right on the page, and short guides for your event. No sign-up, no ads."))),
      mascot ? dovi(mascot.still, mascot.moving) : null),
    group(tr("Alat percuma", "Free tools"), tools),
    group(tr("Panduan", "Guides"), guides));
}

/* ---------- one guide or tool ---------- */

function bold(text) {   // WhatsApp-style *bold*, drawn as <b>; everything else stays plain text
  return String(text).split(/(\*[^*\n]+\*)/).map((part) => (/^\*[^*\n]+\*$/.test(part) ? h("b", {}, part.slice(1, -1)) : part));
}

function block(go, b) {
  const [kind, value, extra] = b;
  if (kind === "p") return h("p", {}, value);
  if (kind === "ul") return h("ul", {}, ...value.map((x) => h("li", {}, x)));
  if (kind === "ol") return h("ol", {}, ...value.map((x) => h("li", {}, x)));
  if (kind === "tip") return h("p", { class: "gd-tip" }, icon("check"), h("span", {}, value));
  if (kind === "tpl") return h("figure", { class: "gd-tpl" }, h("blockquote", {}, value), h("figcaption", {}, extra ? h("span", {}, extra) : h("span"), copyButton(value)));
  if (kind === "wishes") return h("ul", { class: "gd-wishes" }, ...value.map((x) => h("li", {}, h("span", {}, x), copyButton(x, tr("Salin", "Copy"), "gd-copy icon-only"))));
  if (kind === "go") return appLink(go, extra, { class: "gd-go" }, value, icon("arrow"));
  if (kind === "node") return value();
  return null;
}

/**
 * One guide or tool page. `tools` maps a guide's `tool` name to a function that draws it; `related` are the other guides to
 * suggest at the end.
 */
export function guideArticle({ go, item, tools = {}, related = [] }) {
  const d = inLang(item);
  const tool = item.tool && tools[item.tool] ? tools[item.tool]() : null;
  return h("div", { class: "gd gd-page" },
    h("nav", { class: "gd-crumbs", "aria-label": tr("Laluan", "Breadcrumb") },
      appLink(go, GUIDES_PATH, {}, tr("Panduan & alat", "Guides & tools")), h("span", { "aria-hidden": "true" }, "/"), h("span", { "aria-current": "page" }, d.title)),
    h("header", { class: "gd-head" },
      h("div", {},
        h("p", { class: "gd-kind" }, item.tool ? icon("edit") : icon("check"), kindLabel(item)),
        h("h1", {}, d.title),
        h("p", { class: "gd-lede" }, d.lead)),
      h("img", { class: "gd-head-pic", src: item.pic, alt: "", width: 220, height: 220, decoding: "async" })),
    tool ? h("div", { class: "gd-tool-wrap" }, tool) : null,
    h("article", { class: "gd-body", lang: lang() },
      ...d.sections.map((s) => h("section", {}, s.h ? h("h2", {}, s.h) : null, ...s.b.map((b) => block(go, b))))),
    d.cta ? h("aside", { class: "gd-cta" },
      h("img", { src: "/brand/seal.webp", alt: "", width: 56, height: 56 }),
      h("div", {}, h("h2", {}, d.cta.title), h("p", {}, d.cta.text)),
      appLink(go, d.cta.href, { class: "gd-btn" }, d.cta.label, icon("arrow"))) : null,
    related.length ? h("section", { class: "gd-related" }, h("h2", {}, tr("Baca juga", "Read next")), h("div", { class: "gd-grid" }, ...related.map((x) => guideCard(go, x)))) : null);
}

/* ---------- the tools ---------- */

const pad = (n) => String(n).padStart(2, "0");
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromIso = (s) => { const [y, m, d] = String(s).split("-").map(Number); return y && m && d ? new Date(y, m - 1, d) : null; };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const daysBetween = (a, b) => Math.round((b - a) / 86400000);
/** A Saturday about four months from today: a believable wedding date to start from. */
export function sampleWeddingDay() { const d = addDays(today(), 120); return addDays(d, (6 - d.getDay() + 7) % 7); }
const longDate = (d, l = lang()) => new Intl.DateTimeFormat(l === "en" ? "en-MY" : "ms-MY", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);

const field = (label, control, hint) => h("label", { class: "gd-field" }, h("span", {}, label), control, hint ? h("small", {}, hint) : null);

// [days from the wedding, title, what to do] in both languages. Advice, not rules: the page says so.
const TIMELINE = [
  [-90, ["Hantar makluman 'simpan tarikh'", "Send a save-the-date"], ["Untuk keluarga, kawan rapat dan tetamu dari jauh yang perlu memohon cuti atau merancang perjalanan.", "For family, close friends and guests from far away who need to book leave or plan travel."]],
  [-42, ["Hantar kad jemputan", "Send the invitation"], ["Enam hingga lapan minggu sebelum majlis: cukup masa untuk merancang, tidak terlalu awal sehingga terlupa.", "Six to eight weeks before: enough time to plan, not so early that guests forget."]],
  [-21, ["Ingatkan tetamu yang belum menjawab", "Remind guests who have not replied"], ["Satu mesej ringkas kepada yang belum RSVP sahaja, bukan kepada semua.", "One short message to those who have not replied, not to everyone."]],
  [-14, ["Tutup RSVP dan sahkan jumlah", "Close RSVP and confirm numbers"], ["Semak tarikh akhir yang katering anda perlukan, dan tutup RSVP beberapa hari lebih awal.", "Check the deadline your caterer needs, and close RSVP a few days before it."]],
  [-7, ["Kongsi semula lokasi dan atur cara", "Share the location and programme again"], ["Pautan peta, masa ketibaan pengantin, parkir dan kod pakaian jika ada.", "The map link, the couple's arrival time, parking and any dress code."]],
  [-1, ["Peringatan terakhir", "A last reminder"], ["Satu mesej pendek: masa, tempat dan pautan kad.", "One short message: time, place and the card link."]],
  [2, ["Ucapan terima kasih", "Say thank you"], ["Terima kasih kepada tetamu, dengan pautan gambar atau dinding kenangan jika ada.", "Thank your guests, with a link to the photos or memory wall if you have one."]]
];

/** T1: from the wedding date, the dates to save the date, send the card, remind, close RSVP and say thank you. */
export function timelineTool() {
  const input = h("input", { type: "date", value: isoDay(sampleWeddingDay()), required: true });
  const list = h("ol", { class: "gd-timeline" });
  const warn = h("p", { class: "gd-tip warn", hidden: true });
  let lines = [];
  const draw = () => {
    const day = fromIso(input.value);
    if (!day) { list.replaceChildren(); warn.hidden = true; lines = []; return; }
    const now = today(), left = daysBetween(now, day);
    lines = [`${tr("Majlis", "Wedding")}: ${longDate(day)}`];
    list.replaceChildren(...TIMELINE.map(([offset, title, note]) => {
      const when = addDays(day, offset), gap = daysBetween(now, when);
      const status = gap < 0 ? tr("Sudah lepas", "Passed") : gap === 0 ? tr("Hari ini", "Today") : tr(`Dalam ${gap} hari`, `In ${gap} day${gap === 1 ? "" : "s"}`);
      lines.push(`• ${longDate(when)}: ${tr(...title)}`);
      return h("li", { class: gap < 0 ? "past" : "" },
        h("span", { class: "gd-tl-date" }, h("b", {}, longDate(when)), h("small", {}, status)),
        h("span", { class: "gd-tl-what" }, h("strong", {}, tr(...title)), h("span", {}, tr(...note))));
    }));
    warn.hidden = left >= 42;
    warn.replaceChildren(icon("clock"), h("span", {}, left < 0 ? tr("Tarikh ini sudah lepas. Pilih tarikh majlis yang akan datang.", "This date has passed. Pick an upcoming wedding date.")
      : tr(`Majlis anda ${left} hari lagi. Hantar jemputan secepat mungkin, dan beri tetamu tarikh tutup RSVP yang jelas.`, `Your wedding is ${left} days away. Send the invitation as soon as you can, with a clear RSVP deadline.`)));
  };
  input.addEventListener("input", draw);
  draw();
  return h("section", { class: "gd-tool", "aria-label": tr("Perancang tarikh jemputan", "Invitation timeline planner") },
    h("div", { class: "gd-tool-controls" },
      field(tr("Tarikh majlis", "Wedding date"), input),
      copyButton(() => lines.join("\n"), tr("Salin senarai", "Copy the list"), "gd-btn light")),
    warn, list,
    h("p", { class: "gd-small" }, tr("Cadangan umum sahaja. Ikut keperluan keluarga, tempat dan katering anda.", "General suggestions only. Adjust them to your family, venue and caterer.")));
}

// T2's messages. {names} {date} {time} {place} {link} {hi} are filled in; *text* is WhatsApp bold.
const MESSAGES = {
  ms: {
    formal: "{hi}Assalamualaikum dan salam sejahtera.\n\nDengan segala hormatnya, kami menjemput Tuan/Puan sekeluarga ke majlis perkahwinan *{names}*.\n\nTarikh: {date}\nMasa: {time}\nTempat: {place}\n\nKad jemputan, lokasi dan RSVP:\n{link}\n\nKehadiran dan doa restu Tuan/Puan amat kami hargai.",
    casual: "{hi}Kami nak kahwin! 🎉\n\nJemput datang meraikan *{names}*:\n📅 {date}, {time}\n📍 {place}\n\nSemua butiran dan RSVP ada dalam kad ni:\n{link}\n\nJumpa di sana! 🤍",
    doa: "{hi}Assalamualaikum warahmatullahi wabarakatuh.\n\nDengan rasa syukur ke hadrat Ilahi, kami menjemput anda sekeluarga ke majlis perkahwinan *{names}*.\n\nTarikh: {date}\nMasa: {time}\nTempat: {place}\n\nKad jemputan dan RSVP:\n{link}\n\nSemoga Allah memudahkan perjalanan anda dan memberkati pertemuan kita. Doa restu anda amat bermakna buat kami."
  },
  en: {
    formal: "{hi}Peace be upon you.\n\nWe would be honoured to have you and your family at the wedding of *{names}*.\n\nDate: {date}\nTime: {time}\nVenue: {place}\n\nInvitation, location and RSVP:\n{link}\n\nYour presence and blessings mean a great deal to us.",
    casual: "{hi}We're getting married! 🎉\n\nCome celebrate with *{names}*:\n📅 {date}, {time}\n📍 {place}\n\nEverything you need, and the RSVP, is in the card:\n{link}\n\nSee you there! 🤍",
    doa: "{hi}Assalamualaikum warahmatullahi wabarakatuh.\n\nWith gratitude to Allah, we warmly invite you and your family to the wedding of *{names}*.\n\nDate: {date}\nTime: {time}\nVenue: {place}\n\nInvitation and RSVP:\n{link}\n\nMay Allah ease your journey and bless our gathering. Your prayers mean the world to us."
  }
};

/** T2: a WhatsApp invitation in one of three tones, in BM or English, ready to copy or open in WhatsApp. */
export function whatsappTool({ sampleLink }) {
  const text = (props) => h("input", { type: "text", autocomplete: "off", ...props });
  const names = text({ value: "Aiman & Alyana", maxlength: 80 });
  const hi = text({ value: "", maxlength: 60, placeholder: tr("cth. Pak Long", "e.g. Uncle Hamid") });
  const date = h("input", { type: "date", value: isoDay(sampleWeddingDay()) });
  const time = text({ value: tr("11.00 pagi hingga 4.00 petang", "11.00 am to 4.00 pm"), maxlength: 60 });
  const place = text({ value: "Dewan Seri Kenanga, Shah Alam", maxlength: 120 });
  const link = text({ value: sampleLink, maxlength: 200, inputmode: "url", spellcheck: "false" });
  let tone = "formal", msgLang = lang();
  const choice = (name, options, current, set) => h("div", { class: "gd-seg", role: "radiogroup", "aria-label": name },
    ...options.map(([value, label]) => h("button", { type: "button", role: "radio", "aria-checked": String(value === current()), onclick: (e) => {
      set(value); e.currentTarget.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b === e.currentTarget))); draw();
    } }, label)));
  const bubble = h("div", { class: "gd-bubble", "aria-live": "polite" });
  const open = h("a", { class: "gd-btn", target: "_blank", rel: "noopener noreferrer" }, icon("whatsapp"), tr("Buka di WhatsApp", "Open in WhatsApp"));
  let message = "";
  function draw() {
    const day = fromIso(date.value);
    const greet = hi.value.trim();
    message = MESSAGES[msgLang][tone]
      .replace("{hi}", greet ? (msgLang === "en" ? `Dear ${greet},\n\n` : `${greet},\n\n`) : "")
      .replace("{names}", names.value.trim() || "…").replace("{date}", day ? longDate(day, msgLang) : "…")
      .replace("{time}", time.value.trim() || "…").replace("{place}", place.value.trim() || "…").replace("{link}", link.value.trim() || "…");
    bubble.replaceChildren(...bold(message));
    open.href = `https://wa.me/?text=${encodeURIComponent(message)}`;
  }
  for (const el of [names, hi, date, time, place, link]) el.addEventListener("input", draw);
  draw();
  return h("section", { class: "gd-tool gd-wa", "aria-label": tr("Penulis mesej jemputan WhatsApp", "WhatsApp invitation writer") },
    h("div", { class: "gd-wa-form" },
      h("div", { class: "gd-field" }, h("span", {}, tr("Nada", "Tone")),
        choice(tr("Nada", "Tone"), [["formal", tr("Rasmi", "Formal")], ["casual", tr("Santai", "Casual")], ["doa", tr("Dengan doa", "With a prayer")]], () => tone, (v) => { tone = v; })),
      h("div", { class: "gd-field" }, h("span", {}, tr("Bahasa mesej", "Message language")),
        choice(tr("Bahasa mesej", "Message language"), [["ms", "BM"], ["en", "English"]], () => msgLang, (v) => { msgLang = v; })),
      field(tr("Nama pengantin", "The couple"), names),
      field(tr("Nama penerima (pilihan)", "Who it's for (optional)"), hi, tr("Mesej dengan nama terasa lebih peribadi.", "A message with their name feels more personal.")),
      h("div", { class: "gd-two" }, field(tr("Tarikh", "Date"), date), field(tr("Masa", "Time"), time)),
      field(tr("Tempat", "Venue"), place),
      field(tr("Pautan kad", "Card link"), link)),
    h("div", { class: "gd-wa-out" },
      h("p", { class: "gd-wa-label" }, tr("Pratonton mesej", "Message preview")),
      h("div", { class: "gd-chat" }, bubble),
      h("div", { class: "gd-actions" }, copyButton(() => message, tr("Salin mesej", "Copy message"), "gd-btn light"), open)));
}

/** T5: wishes by occasion, each with its own copy button. `sets` = [{ id, label: [ms, en], ms: [...], en: [...] }]. */
export function wishesTool({ sets }) {
  let current = sets[0].id;
  const list = h("ul", { class: "gd-wishes" });
  const tabs = h("div", { class: "gd-seg wrap", role: "tablist", "aria-label": tr("Jenis majlis", "Kind of event") });
  const draw = () => {
    const set = sets.find((s) => s.id === current);
    tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.id === current)));
    list.replaceChildren(...set[lang()].map((x) => h("li", {}, h("span", {}, x), copyButton(x, tr("Salin", "Copy"), "gd-copy icon-only"))));
  };
  tabs.append(...sets.map((s) => h("button", { type: "button", role: "tab", "data-id": s.id, onclick: () => { current = s.id; draw(); } }, tr(...s.label))));
  draw();
  return h("section", { class: "gd-tool", "aria-label": tr("Idea ucapan", "Wish ideas") }, tabs, list,
    h("p", { class: "gd-small" }, tr("Tambah nama mereka dan satu kenangan kecil: ucapan terasa lebih ikhlas.", "Add their name and one small memory: it reads as more sincere.")));
}
