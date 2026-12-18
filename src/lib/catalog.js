// The public catalogue joins the engine's animated artwork to the kit's themes by key.
// scripts/sync-builder-assets.mjs copies the export to /builder/catalog/. Without it (the export is git-ignored in the engine) every
// design falls back to the kit's own theme thumbnail, so the catalogue, the picker and the editor keep working, just without motion.
import kit from "@warkah/card-kit/catalogue.json";
import { h, icon } from "./dom.js";
import { t, pick } from "./i18n.js";
import { selectableThemes } from "./designs.js";

const BASE = "/builder/catalog/";
export { themeCoverPath as themeCoverUrl } from "@warkah/card-kit";

/** The seven families in the export's order, with their preview background colours. */
// name follows the BM | EN switch each time it is read
const family = (ms, tone) => ({ ms, tone, get name() { return t(ms); } });
export const FAMILIES = {
  Flower: family("Bunga", "#f3e8e5"),
  Modern: family("Moden", "#eeeae5"),
  Minimalist: family("Minimalis", "#ebece6"),
  Watercolor: family("Cat Air", "#e7ede7"),
  Cute: family("Comel", "#f4ebe0"),
  Vintage: family("Vintaj", "#eee6d5"),
  Batik: family("Batik", "#eee6db")
};
/** A design's name and description in the chosen language: the kit writes both in Malay and English. Read when shown, so the
 *  catalogue loaded once still follows the BM | EN switch. */
function localised(d, th) {
  const msName = th?.label?.ms || d.name;
  return Object.defineProperties(d, {
    name: { get: () => pick(msName, th?.label?.en), enumerable: true },
    label: { get: () => pick(msName, th?.label?.en), enumerable: true },
    description: { get: () => pick(th?.description?.ms || "", th?.description?.en), enumerable: true },
    names: { value: [msName, th?.label?.en].filter(Boolean).join(" ") }
  });
}
const PREFIX = { flower: "Flower", modern: "Modern", minimal: "Minimalist", watercolor: "Watercolor", cute: "Cute", vintage: "Vintage", batik: "Batik" };

const themeOf = (key) => kit.themes.find((x) => x.key === key);
const thumb = (path) => (path ? `/builder/${path.replace(/^samples\//, "")}` : "");
/** The kit's own picture of a theme: the opening screen, or the classic home screen. */
export const kitThumb = (key) => { const th = themeOf(key); return thumb(th?.thumbnails?.opening || th?.thumbnails?.classic?.home); };
const familyOf = (key) => PREFIX[String(key).split("-")[0]] || "Modern";

function withMedia(d) {
  const th = themeOf(d.theme);
  const { name, label, description, ...rest } = d;
  return localised({
    ...rest,
    still: `${BASE}screens/${d.theme}.jpg`,
    loop: `${BASE}screens/${d.theme}.mp4`,
    // The phone still, never the 9:16 export: that one is cover-cropped from the phone-shaped background and loses the top and
    // bottom of framed designs (F12, O11, O12, W3, W4 and more).
    art: `${BASE}screens/${d.theme}.jpg`,
    mini: `${BASE}media/${d.theme}-poster.webp`,
    poster: `${BASE}posters/${d.code}.jpg`,
    motion: true
  }, th || { label: { ms: name } });
}

function fromKit() {
  return selectableThemes(kit.themes).map((th) => localised({
    code: "", family: familyOf(th.key), theme: th.key,
    still: kitThumb(th.key), loop: "", art: kitThumb(th.key), mini: "", poster: "", motion: false
  }, { ...th, label: { ms: th.label?.ms || th.name, en: th.label?.en } }));
}

let loading = null;
/** Every selectable design, in the catalogue's order. Resolves to the kit's themes when the export is not deployed. */
export function loadDesigns() {
  return (loading ||= fetch(`${BASE}index.json`)
    .then((r) => (r.ok && (r.headers.get("content-type") || "").includes("json") ? r.json() : Promise.reject(new Error("no catalogue"))))
    .then((data) => {
      const keys = new Set(selectableThemes(kit.themes).map((x) => x.key));
      const list = (data.designs || []).filter((d) => keys.has(d.theme)).map(withMedia);
      if (!list.length) throw new Error("empty catalogue");
      return list;
    })
    .catch(() => fromKit()));
}

/** The design shown for a theme key: from the catalogue when it has one, else built from the kit (an old card on a retired theme still has a name). */
export function designFor(list, key) {
  if (!key) return null;
  const found = list?.find((d) => d.theme === key);
  if (found) return found;
  const th = themeOf(key);
  return th ? localised({ code: "", family: familyOf(key), theme: key, still: kitThumb(key), art: kitThumb(key), loop: "", mini: "", poster: "", motion: false }, { ...th, label: { ms: th.label?.ms || th.name, en: th.label?.en } }) : null;
}

export const familyName = (key) => FAMILIES[key]?.name || key;
export const toneOf = (d) => FAMILIES[d?.family]?.tone || "#f1ebe3";
/** "Moden · O14", or just the family when the design has no printed code. */
export const designLine = (d) => [familyName(d.family), d.code].filter(Boolean).join(" · ");

/** The two A6 faces share the centre of the original 1080 × 1440 poster. */
export function printArtwork(d, lazy = false) {
  if (!d?.poster) return d ? artImage(d, { alt: d.name, lazy }) : null;
  const image = artImage(d, { kind: "poster", alt: t("Depan dan belakang kad {name}", { name: d.name }), lazy });
  image.classList.add("print-artwork");
  image.addEventListener("error", () => image.classList.remove("print-artwork"), { once: true });
  return image;
}

/** An <img> of a design that falls back to the kit thumbnail, then to an empty paper, when a file is missing. */
export function artImage(d, { kind = "art", alt = "", lazy = true } = {}) {
  const img = h("img", { src: d?.[kind] || kitThumb(d?.theme) || "", alt, loading: lazy ? "lazy" : "eager", decoding: "async" });
  img.addEventListener("error", function fallback() {
    const next = kitThumb(d?.theme);
    if (next && !img.src.endsWith(next)) img.src = next;
    else { img.removeEventListener("error", fallback); img.classList.add("missing"); img.removeAttribute("src"); }
  });
  return img;
}

/* ---------- playback: silent inline loops, only while visible, individually pausable ---------- */

const reduce = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false, addEventListener() {} };
const paused = new Set();   // codes the visitor paused by hand: kept across filtering and re-renders
const playing = new Map();  // article -> preview

function update(p) {
  const on = !p.video.paused && p.video.hasAttribute("src");
  p.button.dataset.playing = String(on);
  p.button.setAttribute("aria-label", t(on ? "Jeda pratonton {name}" : "Mainkan pratonton {name}", { name: p.design.name }));
  p.button.replaceChildren(icon(on ? "pause" : "play"));
}
function release(p) {
  const { video } = p;
  if (!video.hasAttribute("src")) return update(p);
  video.pause();
  video.classList.remove("on");
  video.removeAttribute("src");
  video.load();
  update(p);
}
function sync(p) {
  if (!p.visible || !p.design.motion) return release(p);
  const wants = p.manual || (!reduce.matches && !paused.has(p.key));
  if (document.hidden || !wants) { p.video.pause(); return update(p); }
  if (!p.video.hasAttribute("src")) p.video.src = p.design.loop;
  p.video.play().catch(() => update(p));   // blocked autoplay: the still and a play button remain
}
const observer = typeof IntersectionObserver === "function"
  ? new IntersectionObserver((entries) => { for (const e of entries) { const p = playing.get(e.target); if (!p) continue; p.visible = e.intersectionRatio >= 0.35; sync(p); } }, { threshold: [0, 0.35] })
  : null;
reduce.addEventListener?.("change", () => playing.forEach(sync));
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => playing.forEach(sync));

/** Stop and forget every tile that has left the page (called before a re-render). */
export function releaseTiles(root) {
  for (const [el, p] of playing) if (!el.isConnected || root?.contains(el)) { release(p); observer?.unobserve(el); playing.delete(el); }
}

/**
 * One catalogue tile: the stage (still, the silent loop that plays while the tile is in view, the round poster link) and the name, family and code beneath.
 * onOpen(design) opens the detail; onPick(design) is the tile's own "Pilih rekaan" (defaults to onOpen).
 */
export function designTile(d, { onOpen, onPick = onOpen, pickLabel = t("Pilih rekaan"), eager = false, current = false } = {}) {
  const video = h("video", { muted: true, loop: true, playsinline: true, preload: "none", "aria-hidden": "true" });
  video.muted = video.defaultMuted = video.loop = video.playsInline = true;
  const button = h("button", { type: "button", class: "play" });
  const screen = h("button", { type: "button", class: "screen", "aria-label": t("Lihat butiran {name}", { name: d.name }), onclick: () => onOpen?.(d) }, artImage(d, { kind: "still", lazy: !eager }), video);
  const poster = d.poster
    ? h("a", { class: "poster", href: d.poster, target: "_blank", rel: "noopener", title: t("Lihat poster depan dan belakang"), "aria-label": t("Buka poster depan dan belakang {name} ({code})", { name: d.name, code: d.code }) }, artImage(d, { kind: "mini" }))
    : null;
  const article = h("article", { class: `tile${current ? " current" : ""}`, "data-code": d.code || d.theme },
    h("div", { class: "stage", style: `--tone:${toneOf(d)}` }, screen, poster),
    h("div", { class: "tile-meta" },
      h("div", { class: "tile-copy" }, h("h3", {}, d.name), h("p", {}, designLine(d))),
      current ? h("span", { class: "badge ok" }, icon("check"), t("Dipilih")) : h("button", { type: "button", class: "btn light slim", onclick: () => onPick?.(d) }, pickLabel)));
  if (d.motion) {
    const p = { design: d, key: d.code || d.theme, video, button, visible: false, manual: false };
    video.addEventListener("playing", () => { video.classList.add("on"); update(p); });
    video.addEventListener("pause", () => update(p));
    video.addEventListener("error", () => { p.design = { ...d, motion: false }; release(p); button.hidden = true; });
    update(p);
    playing.set(article, p);
    if (observer) observer.observe(article); else { p.visible = true; }
  }
  return article;
}

/** Search text for a design: name, family (both languages), code and its zero-padded number ("O14", "O014", "014"). */
const fold = (v) => String(v).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("ms");
export function matches(d, query, family) {
  if (family && d.family !== family) return false;
  const terms = fold(query).trim().split(/\s+/).filter(Boolean);
  if (!terms.length) return true;
  const n = d.code ? d.code.slice(1).padStart(3, "0") : "";
  const hay = fold([d.names || d.name, d.code, FAMILIES[d.family]?.ms, d.family, n, d.code ? d.code[0] + n : "", d.theme].join(" "));
  return terms.every((x) => hay.includes(x));
}
