import { faceLabel } from "./face-labels.js";
// Picture pickers for the editor, laid out like a character-select screen: every choice as a portrait in a grid at the top, the chosen
// one(s) standing on a stage below, and one button to keep the choice. Used for the couple's doodle faces (couple.face, 80 + 80 faces
// from the kit) and the venue drawing on the Tempat page (venue.art, drawings rendered by scripts/sync-builder-assets.mjs).
import "../pickers.css";
import { AYAT_DEFAULT, AYAT_OPTIONS, DOODLE_DEFAULTS, DOODLE_FACES, VENUE_ARTS, doodleFace } from "@warkah/card-kit";
import { COLOUR_FAMILIES, DRESS_COLOURS, DRESS_PALETTES, PALETTE_GROUPS, colourRow } from "./dress-palettes.js";
import { h, icon } from "./dom.js";
import { t } from "./i18n.js";

const HEADWEAR = /songkok|kopiah|ketayap|tanjak|serban|topi/i;
const faceFilters = {
  groom: [["", "Semua"], ["hair", "Rambut"], ["head", "Bersongkok / berkopiah"]],
  bride: [["", "Semua"], ["hijab", "Bertudung"], ["hair", "Rambut"]]
};
const matchesFilter = (f, key) => !key || (f.who === "groom" ? (key === "head") === HEADWEAR.test(f.label) : f.style === key);

/**
 * A face as an inline SVG (drawn in currentColor on --face-paper), or an empty frame when the id is unknown.
 * `greet`: the animated face (as on the card's Mempelai page), which plays its greeting once when it is put on screen.
 */
export function faceArt(id, label = "", { greet = false } = {}) {
  const who = id?.startsWith("f") ? "bride" : "groom";
  const span = h("span", { class: `face-art ${who}${greet ? " greet" : ""}`, "aria-hidden": label ? null : "true" });
  span.innerHTML = doodleFace(id, label, greet) || "";
  return span;
}
export const venueSrc = (id) => `/builder/venues/${id}.svg`;
export const venueLabel = (id) => VENUE_ARTS.find((a) => a.id === id)?.label || "";
export { AYAT_DEFAULT, AYAT_OPTIONS, DOODLE_DEFAULTS, DOODLE_FACES, DRESS_COLOURS, DRESS_PALETTES, VENUE_ARTS };
/** A row of paint dabs, painted like the card's Tema warna page. */
export const dabRow = (colors, cls = "") => h("span", { class: `dabs ${cls}` }, ...colors.map(([label, hex]) => h("i", { class: "dab", style: `--dab:${hex}`, title: t(label) })));

/** The modal frame shared by both pickers. Returns { dialog, close }. Focus goes to the title and back to the trigger. */
function frame({ title, lede, body, onKeep, keepLabel = t("Guna pilihan ini") }) {
  const trigger = document.activeElement;
  const heading = h("h2", { id: "pick-title", tabindex: "-1" }, title);
  const dialog = h("dialog", { class: "dlg pick-dlg", "aria-labelledby": "pick-title" },
    h("div", { class: "pick-head" },
      h("div", {}, heading, lede ? h("p", { class: "quiet" }, lede) : null),
      h("button", { type: "button", class: "iconbtn", "aria-label": t("Tutup"), onclick: () => dialog.close() }, icon("close"))),
    body,
    h("div", { class: "pick-foot" },
      h("button", { type: "button", class: "btn light", onclick: () => dialog.close() }, t("Batal")),
      h("button", { type: "button", class: "btn primary", onclick: () => { onKeep(); dialog.close(); } }, keepLabel)));
  dialog.addEventListener("close", () => { dialog.remove(); trigger?.focus?.(); });
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  document.body.append(dialog);
  dialog.showModal();
  heading.focus();
  return dialog;
}

/**
 * The couple's faces. `value` is { groom, bride } (either may be empty: the design's own pair is shown, marked "Asal rekaan").
 * onKeep({ groom, bride }) receives null for a side left on the design's default.
 */
export function openFacePicker({ value = {}, defaults = DOODLE_DEFAULTS, start = "groom", onKeep }) {
  const chosen = { groom: value.groom || "", bride: value.bride || "" };
  let who = start;
  let filter = "";
  const grid = h("div", { class: "pick-grid faces", role: "radiogroup" });
  const tabs = h("div", { class: "chips pick-filters", role: "group", "aria-label": t("Tapis wajah") });
  const count = h("span", { class: "quiet pick-count", "aria-live": "polite" });
  const slots = {};
  const shown = (side) => chosen[side] || defaults[side];

  const slot = (side, label) => {
    const art = h("span", { class: "slot-art" });
    const name = h("small", {});
    const btn = h("button", { type: "button", class: "slot", "data-side": side, onclick: () => { who = side; filter = ""; paint(); } },
      art, h("span", { class: "slot-plinth", "aria-hidden": "true" }), h("strong", {}, label), name);
    slots[side] = { btn, art, name };
    return btn;
  };
  const stage = h("div", { class: "pick-stage two" }, slot("groom", t("Pengantin lelaki")), slot("bride", t("Pengantin perempuan")));

  function paintSlots() {
    for (const side of ["groom", "bride"]) {
      const s = slots[side], id = shown(side), f = DOODLE_FACES.find((x) => x.id === id);
      if (s.shown !== id) { s.art.replaceChildren(faceArt(id, "", { greet: true })); s.shown = id; }
      s.name.textContent = chosen[side] ? `${id.toUpperCase()} · ${faceLabel(f?.label, true)}` : t("Asal rekaan");
      s.btn.setAttribute("aria-pressed", String(side === who));
      s.btn.setAttribute("aria-label", t("Pilih wajah {who}", { who: side === "groom" ? t("pengantin lelaki") : t("pengantin perempuan") }));
    }
  }
  function paintTabs() {
    tabs.replaceChildren(...faceFilters[who].map(([key, label]) => h("button", { type: "button", class: "chip", "aria-pressed": String(filter === key), onclick: () => { filter = key; paintGrid(); paintTabs(); } }, t(label))));
  }
  function paintGrid() {
    const list = DOODLE_FACES.filter((f) => f.who === who && matchesFilter(f, filter));
    count.textContent = t("{n} wajah", { n: list.length });
    grid.setAttribute("aria-label", who === "groom" ? t("Wajah pengantin lelaki") : t("Wajah pengantin perempuan"));
    grid.replaceChildren(...list.map((f) => {
      const on = shown(who) === f.id;
      const cell = h("button", { type: "button", class: "pick-cell", role: "radio", "aria-checked": String(on), title: faceLabel(f.label), "aria-label": `${f.id.toUpperCase()}, ${faceLabel(f.label)}`,
        onclick: () => { chosen[who] = f.id; paintSlots(); paintGrid(); } },
        faceArt(f.id), h("span", { class: "pick-code" }, f.id.toUpperCase()), f.id === defaults[who] ? h("span", { class: "pick-tag" }, t("Asal")) : null);
      return cell;
    }));
  }
  function paint() { paintSlots(); paintTabs(); paintGrid(); }

  const body = h("div", { class: "pick-body" },
    h("div", { class: "pick-top" }, tabs, count),
    grid,
    stage);
  frame({ title: t("Wajah pengantin"), lede: t("Pilih satu wajah untuk setiap pengantin. Tekan pengantin di bawah untuk menukar siapa yang dipilih."), body,
    onKeep: () => onKeep?.({ groom: chosen.groom || null, bride: chosen.bride || null }) });
  paint();
}

/**
 * The venue drawing. value: "auto" | one of VENUE_ARTS | "none". `guess` is the drawing "auto" picks from the venue's name.
 */
export function openVenuePicker({ value = "auto", guess = "rumah", onKeep }) {
  let chosen = value || "auto";
  const grid = h("div", { class: "pick-grid venues", role: "radiogroup", "aria-label": t("Lukisan tempat") });
  const art = h("span", { class: "slot-art venue" });
  const caption = h("strong", {});
  const note = h("small", {});
  const stage = h("div", { class: "pick-stage one" }, h("div", { class: "slot", "aria-live": "polite" }, art, h("span", { class: "slot-plinth", "aria-hidden": "true" }), caption, note));

  const options = [
    { id: "auto", label: t("Ikut nama tempat"), img: guess },
    ...VENUE_ARTS.map((a) => ({ id: a.id, label: a.label, img: a.id })),
    { id: "none", label: t("Tiada lukisan"), img: "" }
  ];
  function paint() {
    const o = options.find((x) => x.id === chosen) || options[0];
    art.replaceChildren(o.img ? h("img", { src: venueSrc(o.img), alt: "" }) : h("span", { class: "venue-none" }, icon("close")));
    caption.textContent = o.id === "auto" ? `${t("Ikut nama tempat")} · ${venueLabel(guess)}` : o.label;
    note.textContent = o.id === "auto" ? t("Dipilih daripada nama tempat anda.") : o.id === "none" ? t("Halaman Tempat tanpa lukisan.") : t("Dilukis dalam warna rekaan anda.");
    grid.replaceChildren(...options.map((x) => h("button", { type: "button", class: "pick-cell venue", role: "radio", "aria-checked": String(x.id === chosen), onclick: () => { chosen = x.id; paint(); } },
      x.img ? h("img", { src: venueSrc(x.img), alt: "", loading: "lazy" }) : h("span", { class: "venue-none" }, icon("close")),
      h("span", { class: "pick-name" }, x.label), x.id === "auto" ? h("span", { class: "pick-tag" }, t("Auto")) : null)));
  }
  frame({ title: t("Lukisan tempat"), lede: t("Lukisan di halaman Tempat kad anda. Warna mengikut rekaan yang anda pilih."), body: h("div", { class: "pick-body venue" }, grid, stage),
    onKeep: () => onKeep?.(chosen) });
  paint();
}

/** The verse on the Ayat page (ayat.id): every verse as a card with its Arabic and Malay, the chosen one read in full below. */
export function openAyatPicker({ value, onKeep }) {
  let chosen = value || AYAT_DEFAULT;
  const grid = h("div", { class: "pick-grid ayat", role: "radiogroup", "aria-label": t("Ayat Al-Quran") });
  const arabic = h("p", { class: "ayat-ar", lang: "ar", dir: "rtl" });
  const malay = h("p", { class: "ayat-ms" });
  const ref = h("strong", {});
  const stage = h("div", { class: "pick-stage one ayat-stage", "aria-live": "polite" }, h("div", { class: "ayat-read" }, ref, arabic, malay));
  function paint() {
    const a = AYAT_OPTIONS.find((x) => x.id === chosen) || AYAT_OPTIONS[0];
    ref.textContent = `Surah ${a.surah} (${a.ref})`; arabic.textContent = a.arabic; malay.textContent = a.ms;
    grid.replaceChildren(...AYAT_OPTIONS.map((x) => h("button", { type: "button", class: "pick-cell ayat", role: "radio", "aria-checked": String(x.id === chosen), onclick: () => { chosen = x.id; paint(); } },
      h("span", { class: "ayat-cell-ar", lang: "ar", dir: "rtl" }, x.arabic),
      h("span", { class: "pick-name" }, `${x.surah} · ${x.ref}`),
      x.id === AYAT_DEFAULT ? h("span", { class: "pick-tag" }, t("Asal")) : null)));
  }
  frame({ title: t("Ayat Al-Quran"), lede: t("Ayat tentang perkahwinan dan pasangan, dengan terjemahan. Ayat pilihan dipaparkan di halaman Ayat kad anda."),
    body: h("div", { class: "pick-body venue" }, grid, stage), onKeep: () => onKeep?.(chosen) });
  paint();
}

/** A dress-code palette (dressCode.colors): every palette as paint dabs, grouped, the chosen one painted large with its colour names. */
export function openPalettePicker({ value = "", onKeep }) {
  let chosen = value || "";
  let group = "";
  const grid = h("div", { class: "pick-grid palettes", role: "radiogroup", "aria-label": t("Palet warna pakaian") });
  const tabs = h("div", { class: "chips pick-filters", role: "group", "aria-label": t("Kumpulan palet") });
  const count = h("span", { class: "quiet pick-count", "aria-live": "polite" });
  const big = h("div", { class: "palette-big" });
  const name = h("strong", {});
  const stage = h("div", { class: "pick-stage one", "aria-live": "polite" }, h("div", { class: "slot" }, big, name));
  function paintStage() {
    const p = DRESS_PALETTES.find((x) => x.id === chosen);
    big.replaceChildren(...(p ? p.colors.map(([label, hex]) => h("span", { class: "palette-dab" }, h("i", { class: "dab", style: `--dab:${hex}` }), h("small", {}, t(label)))) : [h("span", { class: "quiet" }, t("Pilih satu palet di atas."))]));
    name.textContent = p ? t(p.name) : "";
  }
  function paint() {
    tabs.replaceChildren(...[["", "Semua"], ...PALETTE_GROUPS].map(([key, label]) => h("button", { type: "button", class: "chip", "aria-pressed": String(group === key), onclick: () => { group = key; paint(); } }, t(label))));
    const list = DRESS_PALETTES.filter((x) => !group || x.group === group);
    count.textContent = t("{n} palet", { n: list.length });
    grid.replaceChildren(...list.map((x) => h("button", { type: "button", class: "pick-cell palette", role: "radio", "aria-checked": String(x.id === chosen), onclick: () => { chosen = x.id; paint(); } },
      dabRow(x.colors, "palette-cell-dabs"), h("span", { class: "pick-name" }, t(x.name)))));
    paintStage();
  }
  frame({ title: t("Tema warna pakaian"), lede: t("Warna yang tetamu diminta pakai, dicalit seperti di kad anda. Warna rekaan kad tidak berubah."),
    body: h("div", { class: "pick-body" }, h("div", { class: "pick-top" }, tabs, count), grid, stage), keepLabel: t("Guna palet ini"),
    onKeep: () => { const p = DRESS_PALETTES.find((x) => x.id === chosen); if (p) onKeep?.(p); } });
  paint();
}

export const MAX_DRESS_COLOURS = 5;

/**
 * The dress code, one colour at a time: every colour as a paint dab (like the card's Tema warna page), grouped by family.
 * Tapping adds it (numbered in the order picked, up to five); tapping again takes it out. `value` is dressCode.colors;
 * onKeep(rows) receives the new dressCode.colors.
 */
export function openColourPicker({ value = [], onKeep }) {
  let chosen = value.filter((c) => c?.hex).map((c) => ({ label: c.label, hex: c.hex.toUpperCase() })).slice(0, MAX_DRESS_COLOURS);
  let family = "";
  const grid = h("div", { class: "pick-grid colours", role: "group", "aria-label": t("Warna pakaian") });
  const tabs = h("div", { class: "chips pick-filters", role: "group", "aria-label": t("Keluarga warna") });
  const count = h("span", { class: "pick-count", "aria-live": "polite" });
  const stageRow = h("div", { class: "palette-big" });
  const note = h("small", { class: "quiet" });
  const stage = h("div", { class: "pick-stage one" }, h("div", { class: "slot" }, stageRow, note));
  const keep = () => onKeep?.(chosen.map(colourRow));
  const at = (hex) => chosen.findIndex((c) => c.hex === hex);
  const toggle = (c) => {
    const i = at(c.hex);
    if (i >= 0) chosen.splice(i, 1);
    else if (chosen.length < MAX_DRESS_COLOURS) chosen.push({ label: c.label, hex: c.hex });
    paint();
  };
  function paint() {
    tabs.replaceChildren(...[["", "Semua"], ...COLOUR_FAMILIES].map(([key, label]) => h("button", { type: "button", class: "chip", "aria-pressed": String(family === key), onclick: () => { family = key; paint(); } }, t(label))));
    const full = chosen.length >= MAX_DRESS_COLOURS;
    count.textContent = t("{n} / {max} dipilih", { n: chosen.length, max: MAX_DRESS_COLOURS });
    count.classList.toggle("full", full);
    grid.replaceChildren(...DRESS_COLOURS.filter((c) => !family || c.family === family).map((c) => {
      const i = at(c.hex);
      return h("button", { type: "button", class: "pick-cell colour", "aria-pressed": String(i >= 0), disabled: full && i < 0, title: t(c.label), onclick: () => toggle(c) },
        h("i", { class: "dab", style: `--dab:${c.hex}` }), h("span", { class: "pick-name" }, t(c.label)), i >= 0 ? h("span", { class: "pick-num" }, String(i + 1)) : null);
    }));
    stageRow.replaceChildren(...(chosen.length ? chosen.map((c, i) => h("span", { class: "palette-dab" },
      h("i", { class: "dab", style: `--dab:${c.hex}` }), h("small", {}, t(c.label)),
      h("button", { type: "button", class: "dab-x", "aria-label": t("Buang {name}", { name: t(c.label) }), onclick: () => { chosen.splice(i, 1); paint(); } }, icon("close")))) : [h("span", { class: "quiet" }, t("Tekan warna di atas untuk menambah."))]));
    note.textContent = full ? t("Sudah lima warna. Buang satu untuk menukar.") : t("Pilih sehingga {max} warna, satu demi satu.", { max: MAX_DRESS_COLOURS });
  }
  frame({ title: t("Tema warna pakaian"), lede: t("Warna yang tetamu diminta pakai, dicalit seperti di kad anda. Warna rekaan kad tidak berubah."),
    body: h("div", { class: "pick-body" }, h("div", { class: "pick-top" }, tabs, count), grid, stage), keepLabel: t("Guna warna ini"), onKeep: keep });
  paint();
}
