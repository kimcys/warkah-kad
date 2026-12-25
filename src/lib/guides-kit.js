// Panduan & alat (guides and tools): the pages under /panduan and the section that points to them on the home page. The same file in
// Warkah Kad and Warkah Kenang (src/lib/guides-kit.js in both: change them together). Each site keeps its own list of guides
// (src/lib/guides-content.js), its own header and footer, and its own routes; this file only lays the pages out and runs the tools.
//
// A guide: { slug, pic, tool?, ms: { title, short, description, lead, sections: [{ h, b: [blocks] }], cta? }, en, zh, ta: { …the same } }
// Blocks: ["p", text]  ["ul", [items]]  ["ol", [items]]  ["tpl", text, note?] (a template with a copy button)  ["tip", text]
//         ["wishes", [texts]] (short lines, each with its own copy button)  ["go", label, href] (a link to another page of the site)
//         ["node", () => element] (anything else the site draws itself)
// Every text is written out in each language in the content file, so nothing here goes through the site's dictionary. The site
// speaks Bahasa Malaysia (the source), English, Simplified Chinese and Tamil; a site that has only ms and en (or a guide not yet
// translated) simply leaves the zh and ta out, and the page falls back to English, then to Bahasa Malaysia.
import { h, icon, toast } from "./dom.js";
import { getLang } from "./i18n.js";

const LANGS = ["ms", "en", "zh", "ta"];
export const lang = () => (LANGS.includes(getLang()) ? getLang() : "ms");
/** Texts written side by side, in the order ms, en, zh, ta: the one for the language on screen, else the English, else the Malay. */
export const tr = (ms, en, zh, ta) => ({ ms, en, zh, ta })[lang()] ?? en ?? ms;
/** A guide's (or any { ms, en, zh?, ta? } object's) block for the language on screen, with the same fallback. */
export const inLang = (item) => item[lang()] || item.en || item.ms;
/** Locales for dates: Malaysian English and Malay, Simplified Chinese, Malaysian Tamil. */
const LOCALES = { ms: "ms-MY", en: "en-MY", zh: "zh-Hans", ta: "ta-MY" };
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
  toast(tr("Disalin", "Copied", "已复制", "நகலெடுக்கப்பட்டது"));
}
/** A small "Salin" button; `text` is read when it is pressed, so it always copies what is on screen. */
export function copyButton(text, label = tr("Salin", "Copy", "复制", "நகலெடு"), cls = "gd-copy") {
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

const kindLabel = (item) => (item.tool ? tr("Alat", "Tool", "工具", "கருவி") : tr("Panduan", "Guide", "指南", "வழிகாட்டி"));

export function guideCard(go, item) {
  const d = inLang(item);
  return appLink(go, guidePath(item), { class: `gd-card${item.tool ? " is-tool" : ""}` },
    h("span", { class: "gd-card-pic" }, h("img", { src: item.pic, alt: "", width: 220, height: 220, loading: "lazy", decoding: "async" })),
    h("span", { class: "gd-kind" }, item.tool ? icon("edit") : icon("check"), kindLabel(item)),
    h("strong", { class: "gd-card-title" }, d.title),
    h("span", { class: "gd-card-text" }, d.short),
    h("span", { class: "gd-more" }, item.tool ? tr("Cuba alat", "Try the tool", "试用工具", "கருவியைப் பயன்படுத்துங்கள்") : tr("Baca panduan", "Read the guide", "阅读指南", "வழிகாட்டியைப் படியுங்கள்"), icon("arrow")));
}

/** The home page's "Panduan & alat" section: Dovi reading, a heading, the cards, a link to the full list. */
export function guidesTeaser({ go, items, mascot, sectionClass = "", id = "panduan" }) {
  return h("section", { class: `gd-teaser ${sectionClass}`, id, "aria-labelledby": `${id}-title` },
    h("div", { class: "gd-teaser-head" },
      h("div", {},
        h("p", { class: "gd-eyebrow" }, tr("Panduan & alat", "Guides & tools", "指南与工具", "வழிகாட்டிகளும் கருவிகளும்")),
        h("h2", { id: `${id}-title` }, tr("Rancang dengan lebih tenang.", "Plan with a calmer mind.", "从容筹备，安心办喜事。", "நிம்மதியாகத் திட்டமிடுங்கள்.")),
        h("p", { class: "gd-lede" }, tr("Alat percuma dan panduan ringkas, ditulis untuk majlis di Malaysia. Tiada pendaftaran.", "Free tools and short guides, written for events in Malaysia. No sign-up.",
          "为马来西亚喜宴而写的免费工具与简明指南。无需注册。", "மலேசிய நிகழ்வுகளுக்காக எழுதப்பட்ட இலவசக் கருவிகளும் சுருக்கமான வழிகாட்டிகளும். பதிவு தேவையில்லை."))),
      mascot ? dovi(mascot.still, mascot.moving) : null),
    h("div", { class: "gd-grid" }, ...items.map((item) => guideCard(go, item))),
    appLink(go, GUIDES_PATH, { class: "gd-all" }, tr("Lihat semua panduan", "See all guides", "查看全部指南", "எல்லா வழிகாட்டிகளையும் பாருங்கள்"), icon("arrow")));
}

/** /panduan: the tools first, then the guides. */
export function guideIndex({ go, items, mascot }) {
  const tools = items.filter((x) => x.tool), guides = items.filter((x) => !x.tool);
  const group = (title, list) => list.length ? h("section", { class: "gd-group" }, h("h2", {}, title), h("div", { class: "gd-grid" }, ...list.map((item) => guideCard(go, item)))) : null;
  return h("div", { class: "gd gd-index" },
    h("header", { class: "gd-index-head" },
      h("div", {},
        h("p", { class: "gd-eyebrow" }, tr("Panduan & alat", "Guides & tools", "指南与工具", "வழிகாட்டிகளும் கருவிகளும்")),
        h("h1", {}, tr("Rancang dengan lebih tenang.", "Plan with a calmer mind.", "从容筹备，安心办喜事。", "நிம்மதியாகத் திட்டமிடுங்கள்.")),
        h("p", { class: "gd-lede" }, tr("Alat percuma yang terus berfungsi di halaman ini, dan panduan ringkas untuk majlis anda. Tiada pendaftaran, tiada iklan.", "Free tools that work right on the page, and short guides for your event. No sign-up, no ads.",
          "在本页直接使用的免费工具，以及为您喜宴准备的简明指南。无需注册，没有广告。", "இந்தப் பக்கத்திலேயே இயங்கும் இலவசக் கருவிகளும், உங்கள் நிகழ்வுக்கான சுருக்கமான வழிகாட்டிகளும். பதிவு இல்லை, விளம்பரம் இல்லை."))),
      mascot ? dovi(mascot.still, mascot.moving) : null),
    group(tr("Alat percuma", "Free tools", "免费工具", "இலவசக் கருவிகள்"), tools),
    group(tr("Panduan", "Guides", "指南", "வழிகாட்டிகள்"), guides));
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
  if (kind === "wishes") return h("ul", { class: "gd-wishes" }, ...value.map((x) => h("li", {}, h("span", {}, x), copyButton(x, tr("Salin", "Copy", "复制", "நகலெடு"), "gd-copy icon-only"))));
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
    h("nav", { class: "gd-crumbs", "aria-label": tr("Laluan", "Breadcrumb", "导航路径", "வழித்தடம்") },
      appLink(go, GUIDES_PATH, {}, tr("Panduan & alat", "Guides & tools", "指南与工具", "வழிகாட்டிகளும் கருவிகளும்")), h("span", { "aria-hidden": "true" }, "/"), h("span", { "aria-current": "page" }, d.title)),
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
    related.length ? h("section", { class: "gd-related" }, h("h2", {}, tr("Baca juga", "Read next", "延伸阅读", "மேலும் படியுங்கள்")), h("div", { class: "gd-grid" }, ...related.map((x) => guideCard(go, x)))) : null);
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
const longDate = (d, l = lang()) => new Intl.DateTimeFormat(LOCALES[l] || LOCALES.ms, { weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);

const field = (label, control, hint) => h("label", { class: "gd-field" }, h("span", {}, label), control, hint ? h("small", {}, hint) : null);

// [days from the wedding, title, what to do], each as [ms, en, zh, ta]. Advice, not rules: the page says so.
const TIMELINE = [
  [-90, ["Hantar makluman 'simpan tarikh'", "Send a save-the-date", "发送“预留日期”通知", "'தேதியை ஒதுக்குங்கள்' அறிவிப்பை அனுப்புங்கள்"], ["Untuk keluarga, kawan rapat dan tetamu dari jauh yang perlu memohon cuti atau merancang perjalanan.", "For family, close friends and guests from far away who need to book leave or plan travel.", "通知家人、好友，以及需要请假或安排行程的远方宾客。", "விடுப்பு எடுக்கவோ பயணத்தைத் திட்டமிடவோ வேண்டிய குடும்பத்தினர், நெருங்கிய நண்பர்கள், தொலைவில் உள்ள விருந்தினர்களுக்கு."]],
  [-42, ["Hantar kad jemputan", "Send the invitation", "发送请柬", "அழைப்பிதழை அனுப்புங்கள்"], ["Enam hingga lapan minggu sebelum majlis: cukup masa untuk merancang, tidak terlalu awal sehingga terlupa.", "Six to eight weeks before: enough time to plan, not so early that guests forget.", "婚礼前六至八周：宾客有足够时间安排，又不会因太早而忘记。", "திருமணத்துக்கு ஆறு முதல் எட்டு வாரங்களுக்கு முன்: விருந்தினர்கள் திட்டமிடப் போதுமான நேரம்; மறந்துவிடும் அளவுக்கு மிக முன்கூட்டியும் அல்ல."]],
  [-21, ["Ingatkan tetamu yang belum menjawab", "Remind guests who have not replied", "提醒尚未回复的宾客", "பதில் அளிக்காத விருந்தினர்களுக்கு நினைவூட்டுங்கள்"], ["Satu mesej ringkas kepada yang belum RSVP sahaja, bukan kepada semua.", "One short message to those who have not replied, not to everyone.", "只给尚未回复 RSVP 的人发一则简短讯息，不必群发给所有人。", "RSVP பதில் அளிக்காதவர்களுக்கு மட்டும் ஒரு சிறிய செய்தி; எல்லோருக்கும் வேண்டாம்."]],
  [-14, ["Tutup RSVP dan sahkan jumlah", "Close RSVP and confirm numbers", "截止 RSVP，确认人数", "RSVP-ஐ முடித்து எண்ணிக்கையை உறுதிசெய்யுங்கள்"], ["Semak tarikh akhir yang katering anda perlukan, dan tutup RSVP beberapa hari lebih awal.", "Check the deadline your caterer needs, and close RSVP a few days before it.", "先问清楚酒席或餐饮商需要人数的截止日期，再提前几天截止 RSVP。", "உணவு வழங்குநருக்குத் தேவையான கடைசி தேதியைக் கேட்டு, அதற்குச் சில நாட்கள் முன்பே RSVP-ஐ முடித்துவிடுங்கள்."]],
  [-7, ["Kongsi semula lokasi dan atur cara", "Share the location and programme again", "再次分享地点和流程", "இடத்தையும் நிகழ்ச்சி நிரலையும் மீண்டும் பகிருங்கள்"], ["Pautan peta, masa ketibaan pengantin, parkir dan kod pakaian jika ada.", "The map link, the couple's arrival time, parking and any dress code.", "地图链接、新人抵达时间、停车安排，以及服装要求（如有）。", "வரைபட இணைப்பு, மணமக்கள் வருகை நேரம், வாகன நிறுத்தம், ஆடை நெறி ஏதேனும் இருந்தால் அதுவும்."]],
  [-1, ["Peringatan terakhir", "A last reminder", "最后一次提醒", "இறுதி நினைவூட்டல்"], ["Satu mesej pendek: masa, tempat dan pautan kad.", "One short message: time, place and the card link.", "一则简短讯息：时间、地点和请柬链接。", "ஒரு சிறிய செய்தி: நேரம், இடம், அழைப்பிதழ் இணைப்பு."]],
  [2, ["Ucapan terima kasih", "Say thank you", "向宾客致谢", "நன்றி சொல்லுங்கள்"], ["Terima kasih kepada tetamu, dengan pautan gambar atau dinding kenangan jika ada.", "Thank your guests, with a link to the photos or memory wall if you have one.", "感谢宾客光临，如有照片或纪念留言墙，也附上链接。", "விருந்தினர்களுக்கு நன்றி கூறுங்கள்; புகைப்படங்கள் அல்லது நினைவுச் சுவர் இருந்தால் அதன் இணைப்பையும் சேருங்கள்."]]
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
    lines = [`${tr("Majlis", "Wedding", "婚礼", "திருமணம்")}: ${longDate(day)}`];
    list.replaceChildren(...TIMELINE.map(([offset, title, note]) => {
      const when = addDays(day, offset), gap = daysBetween(now, when);
      const status = gap < 0 ? tr("Sudah lepas", "Passed", "已过", "கடந்துவிட்டது") : gap === 0 ? tr("Hari ini", "Today", "今天", "இன்று")
        : tr(`Dalam ${gap} hari`, `In ${gap} day${gap === 1 ? "" : "s"}`, `${gap} 天后`, `இன்னும் ${gap} நாட்களில்`);
      lines.push(`• ${longDate(when)}: ${tr(...title)}`);
      return h("li", { class: gap < 0 ? "past" : "" },
        h("span", { class: "gd-tl-date" }, h("b", {}, longDate(when)), h("small", {}, status)),
        h("span", { class: "gd-tl-what" }, h("strong", {}, tr(...title)), h("span", {}, tr(...note))));
    }));
    warn.hidden = left >= 42;
    warn.replaceChildren(icon("clock"), h("span", {}, left < 0 ? tr("Tarikh ini sudah lepas. Pilih tarikh majlis yang akan datang.", "This date has passed. Pick an upcoming wedding date.", "此日期已过，请选择尚未到来的婚礼日期。", "இந்தத் தேதி கடந்துவிட்டது. வரவிருக்கும் திருமணத் தேதியைத் தேர்ந்தெடுங்கள்.")
      : tr(`Majlis anda ${left} hari lagi. Hantar jemputan secepat mungkin, dan beri tetamu tarikh tutup RSVP yang jelas.`, `Your wedding is ${left} days away. Send the invitation as soon as you can, with a clear RSVP deadline.`,
        `距离婚礼只剩 ${left} 天。请尽快发出请柬，并清楚注明 RSVP 截止日期。`, `உங்கள் திருமணத்துக்கு இன்னும் ${left} நாட்களே உள்ளன. தெளிவான RSVP கடைசி தேதியைக் குறிப்பிட்டு, அழைப்பிதழை விரைவில் அனுப்புங்கள்.`)));
  };
  input.addEventListener("input", draw);
  draw();
  return h("section", { class: "gd-tool", "aria-label": tr("Perancang tarikh jemputan", "Invitation timeline planner", "请柬时间规划器", "அழைப்பிதழ் தேதித் திட்டமிடல் கருவி") },
    h("div", { class: "gd-tool-controls" },
      field(tr("Tarikh majlis", "Wedding date", "婚礼日期", "திருமணத் தேதி"), input),
      copyButton(() => lines.join("\n"), tr("Salin senarai", "Copy the list", "复制清单", "பட்டியலை நகலெடு"), "gd-btn light")),
    warn, list,
    h("p", { class: "gd-small" }, tr("Cadangan umum sahaja. Ikut keperluan keluarga, tempat dan katering anda.", "General suggestions only. Adjust them to your family, venue and caterer.",
      "仅为一般建议。请按家人、场地和酒席的实际需要调整。", "இவை பொதுவான பரிந்துரைகள் மட்டுமே. உங்கள் குடும்பம், மண்டபம், உணவு வழங்குநருக்கு ஏற்ப மாற்றிக்கொள்ளுங்கள்.")));
}

// T2's messages, in each language the tool offers. {names} {date} {time} {place} {link} {hi} are filled in; *text* is WhatsApp bold.
// "doa" is the tone with a Muslim prayer and salam, so it keeps them in every language (Chinese and Tamil Muslim families use it too).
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
  },
  zh: {
    formal: "{hi}谨定于以下日期为 *{names}* 举行婚礼，敬备喜筵，恭请阁下阖府光临。\n\n日期：{date}\n时间：{time}\n地点：{place}\n\n请柬、地点与 RSVP：\n{link}\n\n您的光临与祝福，是我们最大的荣幸。",
    casual: "{hi}我们要结婚啦！🎉\n\n诚邀你一起来为 *{names}* 庆祝：\n📅 {date}，{time}\n📍 {place}\n\n所有详情和 RSVP 都在请柬里：\n{link}\n\n到时见！🤍",
    doa: "{hi}Assalamualaikum warahmatullahi wabarakatuh。\n\n感谢真主的恩典，我们诚挚邀请您和家人出席 *{names}* 的婚礼。\n\n日期：{date}\n时间：{time}\n地点：{place}\n\n请柬与 RSVP：\n{link}\n\n愿真主让您一路平安，并赐福我们的相聚。您的祝福与祈祷对我们意义非凡。"
  },
  ta: {
    formal: "{hi}வணக்கம்.\n\n*{names}* திருமண விழாவுக்குத் தாங்கள் குடும்பத்துடன் வருகை தந்து சிறப்பிக்குமாறு அன்புடன் அழைக்கிறோம்.\n\nதேதி: {date}\nநேரம்: {time}\nஇடம்: {place}\n\nஅழைப்பிதழ், இடம், RSVP:\n{link}\n\nதங்கள் வருகையும் ஆசீர்வாதமும் எங்களுக்கு மிகுந்த மகிழ்ச்சி தரும்.",
    casual: "{hi}எங்களுக்குக் கல்யாணம்! 🎉\n\n*{names}* உடன் கொண்டாட வாருங்கள்:\n📅 {date}, {time}\n📍 {place}\n\nஎல்லா விவரங்களும் RSVP-யும் இந்த அழைப்பிதழில்:\n{link}\n\nஅங்கே சந்திப்போம்! 🤍",
    doa: "{hi}Assalamualaikum warahmatullahi wabarakatuh.\n\nஅல்லாஹ்வுக்கு நன்றி செலுத்தி, *{names}* திருமண விழாவுக்குத் தங்களையும் தங்கள் குடும்பத்தினரையும் அன்புடன் அழைக்கிறோம்.\n\nதேதி: {date}\nநேரம்: {time}\nஇடம்: {place}\n\nஅழைப்பிதழ், RSVP:\n{link}\n\nஅல்லாஹ் தங்கள் பயணத்தை எளிதாக்கி, நம் சந்திப்புக்கு அருள் புரிவானாக. தங்கள் துஆவும் வாழ்த்தும் எங்களுக்கு மிகவும் அர்த்தமுள்ளவை."
  }
};
/** How a message opens when it names the person: "Pak Long," / "Dear Uncle Hamid," / "王伯伯，您好！" / "அன்புள்ள மாமா,". */
const GREETING = { ms: (n) => `${n},\n\n`, en: (n) => `Dear ${n},\n\n`, zh: (n) => `${n}，您好！\n\n`, ta: (n) => `அன்புள்ள ${n},\n\n` };

/** T2: a WhatsApp invitation in one of three tones, in BM, English, Chinese or Tamil, ready to copy or open in WhatsApp. */
export function whatsappTool({ sampleLink }) {
  const text = (props) => h("input", { type: "text", autocomplete: "off", ...props });
  const names = text({ value: "Aiman & Alyana", maxlength: 80 });
  const hi = text({ value: "", maxlength: 60, placeholder: tr("cth. Pak Long", "e.g. Uncle Hamid", "例：王伯伯", "எ.கா. ராமு மாமா") });
  const date = h("input", { type: "date", value: isoDay(sampleWeddingDay()) });
  const time = text({ value: tr("11.00 pagi hingga 4.00 petang", "11.00 am to 4.00 pm", "上午11时至下午4时", "காலை 11.00 முதல் மாலை 4.00 வரை"), maxlength: 60 });
  const place = text({ value: "Dewan Seri Kenanga, Shah Alam", maxlength: 120 });
  const link = text({ value: sampleLink, maxlength: 200, inputmode: "url", spellcheck: "false" });
  let tone = "formal", msgLang = MESSAGES[lang()] ? lang() : "en";
  const choice = (name, options, current, set) => h("div", { class: "gd-seg", role: "radiogroup", "aria-label": name },
    ...options.map(([value, label]) => h("button", { type: "button", role: "radio", "aria-checked": String(value === current()), onclick: (e) => {
      set(value); e.currentTarget.parentElement.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b === e.currentTarget))); draw();
    } }, label)));
  const bubble = h("div", { class: "gd-bubble", "aria-live": "polite" });
  const open = h("a", { class: "gd-btn", target: "_blank", rel: "noopener noreferrer" }, icon("whatsapp"), tr("Buka di WhatsApp", "Open in WhatsApp", "在 WhatsApp 打开", "WhatsApp-இல் திறக்கவும்"));
  let message = "";
  function draw() {
    const day = fromIso(date.value);
    const greet = hi.value.trim();
    message = MESSAGES[msgLang][tone]
      .replace("{hi}", greet ? GREETING[msgLang](greet) : "")
      .replace("{names}", names.value.trim() || "…").replace("{date}", day ? longDate(day, msgLang) : "…")
      .replace("{time}", time.value.trim() || "…").replace("{place}", place.value.trim() || "…").replace("{link}", link.value.trim() || "…");
    bubble.replaceChildren(...bold(message));
    open.href = `https://wa.me/?text=${encodeURIComponent(message)}`;
  }
  for (const el of [names, hi, date, time, place, link]) el.addEventListener("input", draw);
  draw();
  return h("section", { class: "gd-tool gd-wa", "aria-label": tr("Penulis mesej jemputan WhatsApp", "WhatsApp invitation writer", "WhatsApp 邀请讯息生成器", "WhatsApp அழைப்புச் செய்தி எழுதி") },
    h("div", { class: "gd-wa-form" },
      h("div", { class: "gd-field" }, h("span", {}, tr("Nada", "Tone", "语气", "தொனி")),
        choice(tr("Nada", "Tone", "语气", "தொனி"), [["formal", tr("Rasmi", "Formal", "正式", "முறைசார்")], ["casual", tr("Santai", "Casual", "轻松", "இயல்பான")], ["doa", tr("Dengan doa", "With a prayer", "附祈祷", "துஆவுடன்")]], () => tone, (v) => { tone = v; })),
      h("div", { class: "gd-field" }, h("span", {}, tr("Bahasa mesej", "Message language", "讯息语言", "செய்தியின் மொழி")),
        choice(tr("Bahasa mesej", "Message language", "讯息语言", "செய்தியின் மொழி"), [["ms", "BM"], ["en", "English"], ["zh", "中文"], ["ta", "தமிழ்"]], () => msgLang, (v) => { msgLang = v; })),
      field(tr("Nama pengantin", "The couple", "新人姓名", "மணமக்கள் பெயர்"), names),
      field(tr("Nama penerima (pilihan)", "Who it's for (optional)", "收件人称呼（可选）", "பெறுநர் பெயர் (விருப்பத்தேர்வு)"), hi,
        tr("Mesej dengan nama terasa lebih peribadi.", "A message with their name feels more personal.", "写上对方的称呼，讯息更显亲切。", "பெயரைக் குறிப்பிட்டால் செய்தி மேலும் நெருக்கமாக இருக்கும்.")),
      h("div", { class: "gd-two" }, field(tr("Tarikh", "Date", "日期", "தேதி"), date), field(tr("Masa", "Time", "时间", "நேரம்"), time)),
      field(tr("Tempat", "Venue", "地点", "இடம்"), place),
      field(tr("Pautan kad", "Card link", "请柬链接", "அழைப்பிதழ் இணைப்பு"), link)),
    h("div", { class: "gd-wa-out" },
      h("p", { class: "gd-wa-label" }, tr("Pratonton mesej", "Message preview", "讯息预览", "செய்தி முன்னோட்டம்")),
      h("div", { class: "gd-chat" }, bubble),
      h("div", { class: "gd-actions" }, copyButton(() => message, tr("Salin mesej", "Copy message", "复制讯息", "செய்தியை நகலெடு"), "gd-btn light"), open)));
}

/** T5: wishes by occasion, each with its own copy button. `sets` = [{ id, label: [ms, en, zh?, ta?], ms: [...], en: [...], zh?: [...], ta?: [...] }]. */
export function wishesTool({ sets }) {
  let current = sets[0].id;
  const list = h("ul", { class: "gd-wishes" });
  const tabs = h("div", { class: "gd-seg wrap", role: "tablist", "aria-label": tr("Jenis majlis", "Kind of event", "活动类型", "நிகழ்வு வகை") });
  const draw = () => {
    const set = sets.find((s) => s.id === current);
    tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.id === current)));
    list.replaceChildren(...inLang(set).map((x) => h("li", {}, h("span", {}, x), copyButton(x, tr("Salin", "Copy", "复制", "நகலெடு"), "gd-copy icon-only"))));
  };
  tabs.append(...sets.map((s) => h("button", { type: "button", role: "tab", "data-id": s.id, onclick: () => { current = s.id; draw(); } }, tr(...s.label))));
  draw();
  return h("section", { class: "gd-tool", "aria-label": tr("Idea ucapan", "Wish ideas", "祝福语灵感", "வாழ்த்து யோசனைகள்") }, tabs, list,
    h("p", { class: "gd-small" }, tr("Tambah nama mereka dan satu kenangan kecil: ucapan terasa lebih ikhlas.", "Add their name and one small memory: it reads as more sincere.",
      "加上对方的名字和一段小回忆，祝福会显得更真诚。", "அவர்களின் பெயரையும் ஒரு சிறிய நினைவையும் சேருங்கள்: வாழ்த்து இன்னும் மனப்பூர்வமாக இருக்கும்.")));
}
