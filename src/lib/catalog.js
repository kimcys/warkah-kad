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
 *  catalogue loaded once still follows the BM | EN switch. The name shown is the design's code (V13): the owner chose codes only
 *  (22 Dec 2026); the written names stay searchable through `names`, and a retired theme without a code keeps its name. */
function localised(d, th) {
  const msName = th?.label?.ms || d.name;
  return Object.defineProperties(d, {
    name: { get: () => d.code || pick(msName, th?.label?.en), enumerable: true },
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

/** The still's WebP copies (scripts/sync-builder-assets.mjs) as a srcset, when the catalogue has them; else "" and the JPEG alone. */
const stillSrcset = (d, widths) => (d.stillSet && widths?.length ? widths.map((w) => `${BASE}stills/${d.stillSet}-${w}.webp ${w}w`).join(", ") : "");

function withMedia(d, widths) {
  const th = themeOf(d.theme);
  const { name, label, description, stillSet, ...rest } = d;
  return localised({
    ...rest,
    still: `${BASE}screens/${d.theme}.jpg`,
    stillSrcset: stillSrcset(d, widths),
    loop: `${BASE}screens/${d.theme}.mp4`,
    // the 30 s Video gerak (silent catalogue copy), played in the round badge at the top of the e-card
    film: d.film ? `${BASE}films/${d.film}` : "",
    filmHd: d.filmHd ? `${BASE}films/${d.filmHd}` : "",
    filmStill: d.filmStill ? `${BASE}films/${d.filmStill}` : "",
    // the card showcase (the phone and every screen of the card), a square silent loop at the bottom left of the tile
    showcase: d.showcase ? `${BASE}showcase/${d.showcase}` : "",
    showcaseHd: d.showcaseHd ? `${BASE}showcase/${d.showcaseHd}` : "",
    showcaseStill: d.showcaseStill ? `${BASE}showcase/${d.showcaseStill}` : "",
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
      const list = (data.designs || []).filter((d) => keys.has(d.theme)).map((d) => withMedia(d, data.stillWidths));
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
/** The line under a design's code: its family (the code is the title). */
export const designLine = (d) => familyName(d.family);

/** The two A6 faces share the centre of the original 1080 × 1440 poster. */
export function printArtwork(d, lazy = false) {
  if (!d?.poster) return d ? artImage(d, { alt: d.name, lazy }) : null;
  const image = artImage(d, { kind: "poster", alt: t("Depan dan belakang kad {name}", { name: d.name }), lazy });
  image.classList.add("print-artwork");
  image.addEventListener("error", () => image.classList.remove("print-artwork"), { once: true });
  return image;
}

/**
 * A Video gerak order's preview: the design's 30 s film, silent, playing in a loop that never stops (its cover still until it
 * loads). `hd` uses the sharp 720p copy (3 to 4 MB) for the large previews, except on a phone-sized screen, where the 432 px copy
 * (about 1 MB) fills the space as well. `lazy` downloads nothing until the video comes near the screen: autoplay would ignore
 * preload="none", so the source is only set then. Designs without a film show the A6 pair instead.
 */
export function filmArtwork(d, { hd = false, lazy = false } = {}) {
  if (!d?.film) return printArtwork(d, lazy);
  const still = !reduce.matches;
  const src = (hd && d.filmHd && !narrow.matches && d.filmHd) || d.film;
  const deferred = lazy && typeof IntersectionObserver === "function";
  const video = h("video", { class: "film-artwork", src: deferred ? null : src, poster: d.filmStill || "", muted: true, loop: true, playsinline: true,
    autoplay: still && !deferred, preload: lazy ? "none" : "auto", "aria-label": t("Video gerak {name}", { name: d.name }) });
  video.muted = video.defaultMuted = video.loop = video.playsInline = true;
  // a browser that blocks autoplay or pauses the film off screen: start it again when it comes back
  if (still) video.addEventListener("pause", () => { if (!document.hidden && video.isConnected && video.hasAttribute("src")) video.play().catch(() => {}); });
  if (deferred) {
    const near = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      near.disconnect();
      video.src = src;
      if (still) { video.autoplay = true; video.play().catch(() => {}); }
    }, { rootMargin: "200px 0px" });
    near.observe(video);
  }
  return video;
}

/**
 * An <img> of a design that falls back to the kit thumbnail, then to an empty paper, when a file is missing. The phone still ("still") comes
 * as WebP copies sized for its place on the page when the catalogue has them; `sizes` is how wide it shows (default: a small picture).
 */
export function artImage(d, { kind = "art", alt = "", lazy = true, sizes = "(max-width: 699px) 45vw, 240px" } = {}) {
  const srcset = kind === "still" && d?.[kind] ? d.stillSrcset : "";
  const img = h("img", { src: d?.[kind] || kitThumb(d?.theme) || "", srcset: srcset || null, sizes: srcset ? sizes : null, alt, loading: lazy ? "lazy" : "eager", decoding: "async" });
  img.addEventListener("error", function fallback() {
    img.removeAttribute("srcset");   // a missing WebP: the JPEG, then the kit thumbnail
    if (srcset && img.getAttribute("src") === d[kind] && !img.dataset.retried) { img.dataset.retried = "1"; img.src = d[kind]; return; }
    const next = kitThumb(d?.theme);
    if (next && !img.src.endsWith(next)) img.src = next;
    else { img.removeEventListener("error", fallback); img.classList.add("missing"); img.removeAttribute("src"); }
  });
  return img;
}

/* ---------- playback: only the active tile plays (its e-card loop and its round film) ----------
   Active: the tile under the mouse (or with keyboard focus) on a computer; on a touch screen, the visible tile nearest the
   middle of the screen. Every other tile shows its still pictures, so one tile at a time decodes video and downloads it. */

const reduce = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false, addEventListener() {} };
const playing = new Map();  // article -> its previews (the e-card loop, and the round film when the design has one)
const touch = typeof matchMedia === "function" ? matchMedia("(hover: none)") : { matches: false };
const narrow = typeof matchMedia === "function" ? matchMedia("(max-width: 699px)") : { matches: false };
let active = null;          // the article whose previews play

function update(p) {
  if (!p.button) return;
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
  const wants = p.article === active && !reduce.matches;
  if (document.hidden || !wants) { p.video.pause(); return update(p); }
  if (!p.video.hasAttribute("src")) p.video.src = p.src;
  p.video.play().catch(() => update(p));   // blocked autoplay: the still and a play button remain
}
const observer = typeof IntersectionObserver === "function"
  ? new IntersectionObserver((entries) => {
    for (const e of entries) for (const p of playing.get(e.target) || []) { p.visible = e.intersectionRatio >= 0.35; sync(p); }
    if (touch.matches) centre();
  }, { threshold: [0, 0.35] })
  : null;
const each = (fn) => playing.forEach((list) => list.forEach(fn));
function activate(article) {
  if (article === active) return;
  const before = active;
  active = article;
  for (const el of [before, article]) (playing.get(el) || []).forEach(sync);
}
// touch screens: the visible tile whose middle is nearest the middle of the screen
function centre() {
  let best = null, gap = Infinity;
  const mid = innerHeight / 2;
  for (const [el, list] of playing) {
    if (!list[0].visible) continue;
    const r = el.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - mid);
    if (d < gap) { gap = d; best = el; }
  }
  activate(best);
}
let queued = false;
if (typeof addEventListener === "function") addEventListener("scroll", () => {
  if (!touch.matches || queued) return;
  queued = true;
  requestAnimationFrame(() => { queued = false; centre(); });
}, { passive: true });
reduce.addEventListener?.("change", () => each(sync));
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => each(sync));

/** Stop and forget every tile that has left the page (called before a re-render). */
export function releaseTiles(root) {
  for (const [el, list] of playing) if (!el.isConnected || root?.contains(el)) {
    if (el === active) active = null;
    list.forEach(release); observer?.unobserve(el); playing.delete(el);
  }
}

/** The 30 s Video gerak, large, in a dialog: opened from the round badge on a tile. */
export function openFilm(d, trigger) {
  // the sharp copy with music, starting silent (the sound button turns the music on), else the small silent one
  const video = h("video", { src: d.filmHd || d.film, poster: d.filmStill || "", muted: true, loop: true, playsinline: true, autoplay: true,
    "aria-label": t("Video gerak {name}", { name: d.name }) });
  video.muted = video.defaultMuted = video.playsInline = true;
  const label = h("span", {}, t("Bunyi"));
  const sound = d.filmHd ? h("button", { type: "button", class: "btn light slim film-sound", "aria-pressed": "false" }, icon("sound"), label) : null;
  sound?.addEventListener("click", () => {
    video.muted = !video.muted;
    if (video.paused) video.play().catch(() => {});
    sound.setAttribute("aria-pressed", String(!video.muted));
    label.textContent = video.muted ? t("Bunyi") : t("Senyap");
  });
  // tapping the film pauses and resumes it
  video.addEventListener("click", () => (video.paused ? video.play().catch(() => {}) : video.pause()));
  const dialog = h("dialog", { class: "dlg film-dlg", "aria-label": t("Video gerak {name}", { name: d.name }) },
    h("div", { class: "film-head" },
      h("div", {}, h("strong", {}, d.name), h("span", {}, [t("Video gerak 30 saat"), designLine(d)].join(" · "))),
      h("button", { type: "button", class: "iconbtn close", "aria-label": t("Tutup"), onclick: () => dialog.close() }, icon("close"))),
    video,
    sound ? h("div", { class: "film-foot" }, sound) : null);
  dialog.addEventListener("close", () => { video.pause(); dialog.remove(); trigger?.focus?.(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);
  dialog.showModal();
}

/** The card showcase, large, in a dialog: opened from the square at the bottom left of a tile. Silent, looping, the 1080 px copy. */
export function openShowcase(d, trigger) {
  const video = h("video", { class: "showcase-big", src: d.showcaseHd || d.showcase, poster: d.showcaseStill || "", muted: true, loop: true, playsinline: true, autoplay: true,
    "aria-label": t("Semua skrin kad {name}", { name: d.name }) });
  video.muted = video.defaultMuted = video.loop = video.playsInline = true;
  video.addEventListener("click", () => (video.paused ? video.play().catch(() => {}) : video.pause()));
  const dialog = h("dialog", { class: "dlg film-dlg", "aria-label": t("Semua skrin kad {name}", { name: d.name }) },
    h("div", { class: "film-head" },
      h("div", {}, h("strong", {}, d.name), h("span", {}, [t("Semua skrin kad"), designLine(d)].join(" · "))),
      h("button", { type: "button", class: "iconbtn close", "aria-label": t("Tutup"), onclick: () => dialog.close() }, icon("close"))),
    video);
  dialog.addEventListener("close", () => { video.pause(); dialog.remove(); trigger?.focus?.(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);
  dialog.showModal();
}

/**
 * One catalogue tile: the stage (still, the silent loop that plays while the tile is in view, the round poster link) and the name, family and code beneath.
 * onOpen(design) opens the detail; onPick(design) is the tile's own "Pilih rekaan" (defaults to onOpen).
 */
export function designTile(d, { onOpen, onPick = onOpen, pickLabel = t("Pilih rekaan"), eager = false, current = false } = {}) {
  const video = h("video", { muted: true, loop: true, playsinline: true, preload: "none", "aria-hidden": "true" });
  video.muted = video.defaultMuted = video.loop = video.playsInline = true;
  const screen = h("button", { type: "button", class: "screen", "aria-label": t("Lihat butiran {name}", { name: d.name }), onclick: () => onOpen?.(d) }, artImage(d, { kind: "still", lazy: !eager, sizes: "(max-width: 699px) 45vw, 200px" }), video);
  // The round badge at the top of the e-card: the design's 30 s Video gerak, silent, playing while the tile is in view.
  let bubble = null, filmVideo = null;
  if (d.film) {
    filmVideo = h("video", { muted: true, loop: true, playsinline: true, preload: "none", "aria-hidden": "true" });
    filmVideo.muted = filmVideo.defaultMuted = filmVideo.loop = filmVideo.playsInline = true;
    filmVideo.addEventListener("playing", () => filmVideo.classList.add("on"));
    bubble = h("button", { type: "button", class: "film-bubble", title: t("Tonton video gerak"), "aria-label": t("Tonton video gerak {name}", { name: d.name }), onclick: (e) => openFilm(d, e.currentTarget) },
      d.filmStill ? h("img", { src: d.filmStill, alt: "", loading: eager ? "eager" : "lazy", decoding: "async" }) : null, filmVideo);
  }
  // The square at the bottom left: the card showcase (phone and every screen), silent, looping while the tile is in view.
  let showcase = null, showVideo = null;
  if (d.showcase) {
    showVideo = h("video", { muted: true, loop: true, playsinline: true, preload: "none", "aria-hidden": "true" });
    showVideo.muted = showVideo.defaultMuted = showVideo.loop = showVideo.playsInline = true;
    showVideo.addEventListener("playing", () => showVideo.classList.add("on"));
    showcase = h("button", { type: "button", class: "showcase", title: t("Semua skrin kad"), "aria-label": t("Lihat semua skrin kad {name}", { name: d.name }), onclick: (e) => openShowcase(d, e.currentTarget) },
      d.showcaseStill ? h("img", { src: d.showcaseStill, alt: "", loading: eager ? "eager" : "lazy", decoding: "async" }) : null, showVideo);
  }
  const poster = d.poster
    ? h("a", { class: "poster", href: d.poster, target: "_blank", rel: "noopener", title: t("Lihat poster depan dan belakang"), "aria-label": t("Buka poster depan dan belakang {name}", { name: d.name }) }, artImage(d, { kind: "mini" }))
    : null;
  const article = h("article", { class: `tile${current ? " current" : ""}`, "data-code": d.code || d.theme },
    h("div", { class: "stage", style: `--tone:${toneOf(d)}` }, screen, bubble, showcase, poster),
    h("div", { class: "tile-meta" },
      h("div", { class: "tile-copy" }, h("h3", {}, d.name), h("p", {}, designLine(d))),
      current ? h("span", { class: "badge ok" }, icon("check"), t("Dipilih")) : h("button", { type: "button", class: "btn light slim", onclick: () => onPick?.(d) }, pickLabel)));
  if (d.motion) {
    const p = { design: d, article, video, src: d.loop, button: null, visible: false };
    const film = filmVideo && { design: d, article, video: filmVideo, src: d.film, button: null, visible: false };
    const show = showVideo && { design: d, article, video: showVideo, src: d.showcase, button: null, visible: false };
    const list = [p, film, show].filter(Boolean);
    // a computer: the tile under the mouse, or the one with keyboard focus, plays
    article.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") activate(article); });
    article.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse" && active === article) activate(null); });
    article.addEventListener("focusin", () => activate(article));
    article.addEventListener("focusout", (e) => { if (active === article && !article.contains(e.relatedTarget)) activate(null); });
    filmVideo?.addEventListener("error", () => { release(film); bubble.hidden = true; });
    showVideo?.addEventListener("error", () => { release(show); showcase.hidden = true; });
    video.addEventListener("playing", () => { video.classList.add("on"); update(p); });
    video.addEventListener("pause", () => update(p));
    video.addEventListener("error", () => { p.design = { ...d, motion: false }; release(p); });
    update(p);
    playing.set(article, list);
    if (observer) observer.observe(article); else for (const x of list) { x.visible = true; sync(x); }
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
