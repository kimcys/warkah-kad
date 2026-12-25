import { faceLabel } from "./face-labels.js";
// The controls of the invitation builder's form: one function per kind of field in the kit's BUILDER_STEPS.
// Each returns { node, setError(message) }. `value` is what readValue (card-form.js) gives; `onInput(newValue)` is called on every change,
// and the screen turns it into a patch and saves it. The words are Malay (t(): the Malay text is the key).
import { fromIso, toIso, addHours, recolourOptionsFor, recolourOutfit } from "@warkah/card-kit";
import { h, icon } from "./dom.js";
import { t } from "./i18n.js";
import { END_AFTER_HOURS, listShape } from "./card-form.js";
import { todayMyt } from "./session.js";
import { progIcon } from "./programme-icons.js";
import { selectableThemes } from "./designs.js";
import { AYAT_DEFAULT, AYAT_OPTIONS, DOODLE_DEFAULTS, DOODLE_FACES, DRESS_PALETTES, dabRow, faceArt, MAX_DRESS_COLOURS, openAyatPicker, openColourPicker, openFacePicker, openPalettePicker, openVenuePicker, venueLabel, venueSrc } from "./pickers.js";

const LIMITS = { "couple.groom.name": 60, "couple.bride.name": 60, "couple.groom.full": 120, "couple.bride.full": 120, "couple.groom.short": 30, "couple.bride.short": 30, "couple.hashtag": 120, "venue.name": 80, "venue.area": 80, "music.title": 80, "music.artist": 80 };
const PLACEHOLDERS = {
  "couple.groom.full": "Muhammad Aiman Hakim bin Azahari", "couple.groom.short": "Aiman",
  "couple.bride.full": "Nurul Alyana binti Che Aman", "couple.bride.short": "Alyana",
  "couple.hashtag": "#AiLoveYa", "venue.name": "Seri Mentari Glasshall",
  "venue.maps": "https://maps.app.goo.gl/…", "venue.waze": "https://waze.com/ul/…",
  "ayat.ref": "Surah Ar-Rum (30:21)", "duitnow.accountName": "Nama seperti dalam akaun bank", "dressCode.note": "Contoh: Sila elakkan warna putih"
};
const URL_HELP = {
  "ayat.ref": "Biarkan rujukan, ayat dan terjemahan kosong untuk Ar-Rum 30:21.",
  "venue.maps": "Buka tempat itu di Google Maps, tekan Kongsi, kemudian salin pautan.",
  "venue.waze": "Buka tempat itu di Waze, tekan Kongsi, kemudian salin pautan."
};

const requiredMark = (field) => (field.required ? h("span", { class: "req", "aria-hidden": "true" }, " *") : null);

/** A label, a control, a hint and a place for an error: the frame every simple field shares. */
function frame(field, control, { hint, flat = false } = {}) {
  const err = h("span", { class: "err", role: "alert" });
  const node = h("label", { class: flat ? "field flat" : "field" }, h("span", { class: "lab" }, t(field.label), requiredMark(field)), control, hint ? h("span", { class: "muted cd-hint" }, t(hint)) : null, err);
  return { node, setError: (m) => { err.textContent = m || ""; node.classList.toggle("bad", !!m); } };
}

const bind = (el, onInput, read = (e) => e.target.value) => (el.addEventListener("input", (e) => onInput(read(e))), el);

function text(field, { value, onInput }) {
  const kind = field.kind === "url" ? "url" : "text";
  const control = bind(h("input", { type: kind, value, maxlength: LIMITS[field.path] ?? 120, placeholder: field.placeholder ?? PLACEHOLDERS[field.path] ?? "", autocomplete: "off", ...(kind === "url" ? { inputmode: "url", autocapitalize: "none", spellcheck: "false" } : {}) }), onInput);
  return frame(field, control, { hint: field.help || URL_HELP[field.path] });
}

function longtext(field, { value, onInput }) {
  const arabic = field.path === "ayat.arabic";
  return frame(field, bind(h("textarea", { rows: 3, maxlength: 400, ...(arabic ? { dir: "rtl", lang: "ar", placeholder: "…وَمِنْ آيَاتِهِ" } : {}) }, value), onInput), { hint: field.help });
}

function lines(field, { value, onInput }) {
  const rows = field.path === "host.parents" ? 2 : 3;
  return frame(field, bind(h("textarea", { rows, maxlength: 400, autocapitalize: "words" }, value), onInput), { hint: field.help });
}

function number(field, { value, onInput }) {
  return frame(field, bind(h("input", { type: "number", min: 1, max: 10, inputmode: "numeric", value: value === "" ? "" : String(value) }), onInput), { hint: field.help });
}

function select(field, { value, onInput }) {
  if (field.path === "couple.first") {   // the order of the names: two buttons, the card turns at once
    let cur = value || "groom";
    const seg = h("div", { class: "seg order-seg", role: "radiogroup", "aria-label": t(field.label) });
    const paint = () => seg.replaceChildren(...field.options.map((o) => h("button", { type: "button", role: "radio", "aria-checked": String(cur === o.value),
      onclick: () => { cur = o.value; paint(); onInput(cur); } }, t(o.label))));
    paint();
    const err = h("span", { class: "err", role: "alert" });
    const node = h("div", { class: "field" }, h("span", { class: "lab" }, t(field.label)), seg, field.help ? h("span", { class: "muted cd-hint" }, t(field.help)) : null, err);
    return { node, setError: (m) => { err.textContent = m || ""; } };
  }
  const control = h("select", {}, ...(field.options || []).map((o) => h("option", { value: o.value, selected: o.value === (value || field.options[0].value) }, t(o.label))));
  control.addEventListener("change", (e) => onInput(e.target.value));
  return frame(field, control, { hint: field.help });
}

// The invitation stores two MYT timestamps. Both are always rebuilt from the same day.
export function eventSchedule(value, commit) {
  const start = fromIso(value?.start), end = fromIso(value?.end);
  const day = h("input", { type: "date", min: todayMyt(), value: start?.date || end?.date || "" });
  const time = (v) => h("input", { type: "time", value: v || "", step: 60 });
  const from = time(start?.time), until = time(end?.time);
  const err = h("span", { class: "err", role: "alert" });
  let customEnd = !!end;
  const invalid = () => from.value && until.value && from.value >= until.value;
  const setError = (msg) => {
    err.textContent = invalid() ? t("Masa tamat mesti selepas masa mula pada hari yang sama.") : msg || "";
    until.setCustomValidity(invalid() ? err.textContent : "");
  };
  const update = (ev) => {
    if (ev.target === until) customEnd = true;
    const first = toIso(day.value, from.value);
    if (first && !customEnd) {
      const suggested = fromIso(addHours(first, END_AFTER_HOURS));
      until.value = suggested.date === day.value ? suggested.time : "";
    }
    setError();
    commit({ date: { start: first || null, end: invalid() ? null : toIso(day.value, until.value) || null } });
  };
  const label = (name, input) => {
    input.required = true;
    input.addEventListener("input", update);
    return h("label", { class: "field" }, h("span", { class: "lab" }, t(name), requiredMark({ required: true })), input);
  };
  return { node: h("div", { class: "field cd-dt" }, label("Tarikh majlis", day),
    h("div", { class: "cd-two" }, label("Masa mula", from), label("Masa tamat", until)), err), setError };
}

/** The rows of a list (the programme, the people to contact): add, remove, move up and down. */
function list(field, { value, onInput }) {
  const shape = listShape(field.path);
  if (field.flexibleRole && field.path === "contacts") {
    shape.columns = shape.columns.map(col => {
      if (col.key === "role") return {...col, kind:"text", max:60, placeholder:t("Wakil keluarga")};
      return col;
    });
  }
  const rows = value.length ? value.map((r) => ({ ...r })) : [];
  const body = h("div", { class: "cd-rows" });
  const err = h("span", { class: "err", role: "alert" });
  const add = h("button", { type: "button", class: "btn light slim" }, icon("plus"), shape.addLabel);
  const changed = () => { onInput(rows.map((r) => ({ ...r }))); add.disabled = rows.length >= shape.max; };
  const draw = () => {
    body.replaceChildren(...rows.map((row, i) => {
      const cells = shape.columns.map((col) => {
        if (col.key === "icon" && field.path === "aturcara") {   // the programme's icon: pictures to tap, not a dropdown
          const group = h("div", { class: "icon-pick", role: "radiogroup", "aria-label": col.label });
          const paint = () => group.replaceChildren(...col.options.map((o) => h("button", { type: "button", role: "radio", "aria-checked": String((row.icon || "jam") === o.value), title: o.label,
            onclick: () => { row.icon = o.value; paint(); changed(); } }, progIcon(o.value), h("small", {}, o.label))));
          paint();
          return h("div", { class: "cell icon" }, h("span", { class: "muted" }, t("1. Pilih ikon")), group);
        }
        let input;
        if (col.kind === "select") {
          const cur = row[col.key] ?? "";
          const opts = col.options.some((o) => o.value === cur) || !cur ? col.options : [...col.options, { value: cur, label: cur }];   // a value typed before the list existed stays
          input = h("select", { "aria-label": col.label }, ...(col.placeholder ? [h("option", { value: "", selected: !cur, disabled: true }, col.placeholder)] : []),
            ...opts.map((o) => h("option", { value: o.value, selected: o.value === (cur || (col.placeholder ? "" : col.options[0].value)) }, o.label)));
        } else if (col.kind === "time") {   // the time picker: the card prints it as "11:00 AM"
          input = h("input", { type: "time", step: 300, value: col.toInput(row[col.key]), "aria-label": col.label });
        } else input = h("input", { type: col.kind === "tel" ? "tel" : "text", value: row[col.key] ?? "", maxlength: col.max, placeholder: col.placeholder || "", "aria-label": col.label, inputmode: col.kind === "tel" ? "tel" : undefined });
        input.addEventListener(col.kind === "select" ? "change" : "input", () => { row[col.key] = col.kind === "time" ? col.fromInput(input.value) : input.value; changed(); });
        const step = field.path === "aturcara" ? { label: t("2. Nama acara"), time: t("3. Masa") }[col.key] : "";
        return h("label", { class: `cell ${col.key}` }, h("span", { class: "muted" }, step || col.label), input);
      });
      return h("div", { class: "row-card" }, h("div", { class: "cells" }, ...cells),
        h("div", { class: "row-acts" },
          h("button", { type: "button", class: "linkbtn bad", onclick: () => { rows.splice(i, 1); draw(); changed(); } }, t("Padam"))));
    }));
    add.disabled = rows.length >= shape.max;
  };
  add.addEventListener("click", () => { rows.push({ ...shape.blank }); draw(); changed(); body.lastElementChild?.querySelector("input")?.focus(); });
  draw();
  // the programme: how to fill it in, and a typical programme to start from
  const guide = field.path === "aturcara" ? h("div", { class: "prog-guide" },
    h("ol", {},
      h("li", {}, t("Pilih ikon yang sesuai dengan acara.")),
      h("li", {}, t("Tulis nama acara, contoh: Ketibaan pengantin.")),
      h("li", {}, t("Pilih masanya."))),
    h("p", { class: "muted" }, t("Susun acara mengikut masa. Setiap baris terus dipaparkan dalam pratonton di sebelah."))) : null;
  const node = h("div", { class: "field list" }, field.hideLabel ? null : h("span", { class: "lab" }, t(field.label), requiredMark(field)), field.help ? h("span", { class: "muted cd-hint" }, t(field.help)) : null, guide, body, add, err);
  return { node, setError: (m) => { err.textContent = m || ""; node.classList.toggle("bad", !!m); } };
}

/* ---------- pickers (they read the catalogue the kit publishes) ---------- */

const CULTURE = { malay: "Melayu", modern: "Moden" };
export const culturePill = (culture) => h("span", { class: `cd-pill ${culture}` }, t(CULTURE[culture] || culture));

/** The themes as cards with their photographs. `onPick(themeKey)`. */
export function themePicker({ themes, value, onPick, lang = "ms" }) {
  const node = h("div", { class: "cd-themes", role: "radiogroup", "aria-label": t("Tema") });
  const draw = (current) => node.replaceChildren(...selectableThemes(themes, current).map((th) => h("button", { type: "button", class: `cd-theme${th.key === current ? " on" : ""}`, role: "radio", "aria-checked": String(th.key === current), onclick: () => { draw(th.key); onPick(th.key); } },
    h("span", { class: "shots" },
      th.thumbnails?.classic?.home ? h("img", { src: `/builder/${th.thumbnails.classic.home.replace(/^samples\//, "")}`, alt: "", loading: "lazy", decoding: "async" }) : null,
      th.thumbnails?.opening ? h("img", { src: `/builder/${th.thumbnails.opening.replace(/^samples\//, "")}`, alt: "", loading: "lazy", decoding: "async" }) : null),
    h("span", { class: "cd-meta" }, h("strong", {}, th.label[lang] || th.label.ms), culturePill(th.culture), h("span", { class: "muted" }, th.description[lang] || th.description.ms)),
    th.key === current ? h("span", { class: "tick" }, icon("check")) : null)));
  draw(value);
  return { node, set: draw };
}

function paletteField(field, { value, onInput, theme }) {
  const node = h("div", { class: "field" });
  const chips = h("div", { class: "cd-palettes", role: "radiogroup", "aria-label": t(field.label) });
  const draw = (current, themeEntry) => {
    const options = themeEntry ? [{ id: "classic", label: themeEntry.classic.label, swatch: themeEntry.classic.swatch }, ...themeEntry.palettes] : [];
    chips.replaceChildren(...options.map((p) => h("button", { type: "button", class: `cd-chip${(current || "classic") === p.id ? " on" : ""}`, role: "radio", "aria-checked": String((current || "classic") === p.id), onclick: () => { draw(p.id, themeEntry); onInput(p.id); } },
      h("span", { class: "cd-swatch" }, ...p.swatch.map((c) => h("i", { style: `background:${c}` }))), h("span", {}, p.label.ms))));
    if (!themeEntry) chips.replaceChildren(h("span", { class: "muted" }, t("Pilih tema dahulu.")));
  };
  draw(value, theme);
  node.append(h("span", { class: "lab" }, t(field.label)), chips);
  return { node, setError() {}, redraw: (current, themeEntry) => draw(current, themeEntry) };
}

/** Groom or bride: the figures of the library as tiles; the ones that suit the theme's culture come first. */
function modelField(field, { value, onInput, models, culture }) {
  const who = field.path.endsWith("groom") ? "groom" : "bride";
  const node = h("div", { class: "field" });
  const grid = h("div", { class: "cd-models", role: "radiogroup", "aria-label": t(field.label) });
  const list = models.filter((m) => m.who === who).sort((a, b) => Number(b.culture === culture) - Number(a.culture === culture));
  const draw = (current) => grid.replaceChildren(
    h("button", { type: "button", class: `cd-model auto${!current ? " on" : ""}`, role: "radio", "aria-checked": String(!current), onclick: () => { draw(""); onInput(""); } }, h("span", { class: "auto-text" }, t("Ikut tema")), h("small", { class: "muted" }, t("Model yang dipilih untuk tema"))),
    ...list.map((m) => h("button", { type: "button", class: `cd-model${m.id === current ? " on" : ""}`, role: "radio", "aria-checked": String(m.id === current), onclick: () => { draw(m.id); onInput(m.id); } },
      h("img", { src: `/builder/models/${m.file}`, alt: "", loading: "lazy", decoding: "async" }),
      h("span", { class: "mname" }, m.label), h("span", { class: "mtags" }, culturePill(m.culture), m.culture === culture ? h("em", {}, t("Sesuai dengan tema")) : null))));
  draw(value);
  node.append(h("span", { class: "lab" }, t(field.label)), grid);
  return { node, setError() {} };
}

/**
 * The couple's doodle faces (couple.face.groom + couple.face.bride) as one card: both faces side by side, and a button that opens the
 * character-select picker. `faces()` gives { groom, bride } from the draft; onPick({ groom, bride }) saves both. The bride's field draws nothing.
 */
function faceField(field, { faces, defaults = DOODLE_DEFAULTS, onPick }) {
  if (field.path.endsWith("bride")) return { node: h("span", { hidden: true }), setError() {} };
  const row = h("div", { class: "face-pair" });
  const open = (start) => openFacePicker({ value: faces(), defaults, start, onKeep: (v) => { onPick(v); draw(); } });
  const draw = () => {
    const v = faces();
    row.replaceChildren(...["groom", "bride"].map((who) => {
      const id = v[who] || defaults[who];
      const f = DOODLE_FACES.find((x) => x.id === id);
      return h("button", { type: "button", class: "face-tile", onclick: () => open(who), "aria-label": t("Tukar wajah {who}", { who: who === "groom" ? t("pengantin lelaki") : t("pengantin perempuan") }) },
        faceArt(id, "", { greet: true }), h("span", { class: "face-who" }, who === "groom" ? t("Pengantin lelaki") : t("Pengantin perempuan")),
        h("small", {}, v[who] ? `${id.toUpperCase()} · ${faceLabel(f?.label, true)}` : t("Asal rekaan")));
    }));
  };
  draw();
  const node = h("div", { class: "field" },
    h("span", { class: "muted cd-hint" }, t("80 wajah lelaki dan 80 wajah perempuan, dilukis dalam warna kad anda.")),
    row,
    h("button", { type: "button", class: "btn light slim", onclick: () => open("groom") }, icon("grid"), t("Lihat semua wajah")));
  return { node, setError() {}, redraw: draw };
}

/** The venue drawing (venue.art): the current drawing as a picture, and a button that opens the picker with all drawings. */
function venueArtField(field, { value, onInput, guess }) {
  const pic = h("span", { class: "venue-pic" });
  const name = h("strong", {});
  const sub = h("small", { class: "muted" });
  let current = value || "auto";
  const draw = () => {
    const shown = current === "auto" ? guess() : current;
    pic.replaceChildren(current === "none" ? h("span", { class: "venue-none" }, icon("close")) : h("img", { src: venueSrc(shown), alt: "" }));
    name.textContent = current === "none" ? t("Tiada lukisan") : venueLabel(shown);
    sub.textContent = current === "auto" ? t("Dipilih daripada nama tempat") : current === "none" ? t("Halaman Tempat tanpa lukisan") : t("Pilihan anda");
  };
  const open = () => openVenuePicker({ value: current, guess: guess(), onKeep: (v) => { current = v; draw(); onInput(v === "auto" ? "" : v); } });
  draw();
  const node = h("div", { class: "field" },
    h("span", { class: "lab" }, t(field.label)),
    h("button", { type: "button", class: "venue-tile", onclick: open }, pic, h("span", { class: "venue-copy" }, name, sub, h("span", { class: "venue-change" }, t("Tukar lukisan"), icon("arrow")))),
    field.help ? h("span", { class: "muted cd-hint" }, t(field.help)) : null);
  return { node, setError() {}, redraw: draw };
}

/** The verse (ayat.id): the chosen verse as a card, and a button that opens every verse with its translation. */
export function ayatField(field, { value, onInput }) {
  let current = value || AYAT_DEFAULT;
  const tile = h("button", { type: "button", class: "ayat-tile" });
  const draw = () => {
    const a = AYAT_OPTIONS.find((x) => x.id === current) || AYAT_OPTIONS[0];
    tile.replaceChildren(h("span", { class: "ayat-cell-ar", lang: "ar", dir: "rtl" }, a.arabic), h("strong", {}, `Surah ${a.surah} (${a.ref})`),
      h("small", {}, a.ms), h("span", { class: "venue-change" }, t("Lihat semua {n} ayat", { n: AYAT_OPTIONS.length }), icon("arrow")));
  };
  tile.onclick = () => openAyatPicker({ value: current, onKeep: (id) => { current = id; draw(); onInput(id); } });
  draw();
  return { node: h("div", { class: "field" }, h("span", { class: "lab" }, t(field.label)), tile, field.help ? h("span", { class: "muted cd-hint" }, t(field.help)) : null), setError() {} };
}

/** Above the dress-code colours: the current colours as a strip, and a button that opens the ready-made palettes. */
export function paletteButton({ colors, onPick }) {
  const strip = (colors || []).filter((c) => c.hex);
  return h("button", { type: "button", class: "palette-tile", onclick: () => openPalettePicker({ onKeep: onPick }) },
    strip.length ? dabRow(strip.map((c) => [c.label, c.hex])) : null,
    h("strong", {}, strip.length ? t("Tukar palet warna") : t("Pilih palet warna")),
    h("small", {}, t("{n} palet sedia ada, atau tambah warna sendiri di bawah.", { n: DRESS_PALETTES.length })));
}

/** Separate father and mother boxes for the hosts and each doodle. */
function parentsField(field, { value, onInput }) {
  const v = { father: value?.father || "", mother: value?.mother || "" };
  const box = (key, label, placeholder) => {
    const input = h("input", { type: "text", value: v[key], required: !!field.required, maxlength: 90, placeholder, autocomplete: "off" });
    input.addEventListener("input", () => { v[key] = input.value; onInput({ ...v }); });
    return h("label", { class: "field" }, h("span", { class: "lab" }, t(label), requiredMark(field)), input);
  };
  const node = h("div", { class: "field cd-parents" },
    h("span", { class: "lab" }, t(field.label)),
    field.help ? h("span", { class: "muted cd-hint" }, t(field.help)) : null,
    h("div", { class: "cd-two" },
      box("father", "Nama penuh bapa", "Hj. Azahari bin Hj. Jahali"),
      box("mother", "Nama penuh ibu", "Hjh. Fuziyah binti Hj. Matsih")));
  return { node, setError() {} };
}

/** The dress code's colours (dressCode.colors): the chosen ones painted as dabs, and a button that opens the colour picker. */
function dressColorsField(field, { value, onInput }) {
  let rows = Array.isArray(value) ? value : [];
  const body = h("div", { class: "colours-field" });
  const draw = () => {
    const picked = rows.filter((c) => c.hex);
    body.replaceChildren(
      picked.length ? h("div", { class: "dabs" }, ...picked.map((c) => h("span", { class: "palette-dab" }, h("i", { class: "dab", style: `--dab:${c.hex}` }), h("small", {}, t(c.label)))))
        : h("span", { class: "quiet" }, t("Belum ada warna dipilih.")),
      h("button", { type: "button", class: "btn light slim", onclick: () => openColourPicker({ value: rows, onKeep: (next) => { rows = next; draw(); onInput(next); } }) },
        icon("plus"), picked.length ? t("Tukar warna ({n}/{max})", { n: picked.length, max: MAX_DRESS_COLOURS }) : t("Pilih warna")));
  };
  draw();
  return { node: h("div", { class: "field" }, h("span", { class: "lab" }, t(field.label)), field.help ? h("span", { class: "muted cd-hint" }, t(field.help)) : null, body), setError() {} };
}

/** The song: choose a file (MP3 or M4A, up to 6 MB); it is stored with the card. */
function songField(field, { value, onInput, song }) {
  void onInput; void value;
  const err = h("span", { class: "err", role: "alert" });
  const status = h("div", { class: "song-state" });
  const input = h("input", { type: "file", accept: "audio/mpeg,audio/mp4,audio/x-m4a,.mp3,.m4a", class: "cd-hidden", onchange: async () => {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) { err.textContent = t("Fail terlalu besar (maksimum 6 MB)."); return; }
    err.textContent = ""; pick.disabled = true; pick.textContent = t("Memuat naik…");
    try { await song.upload(file); } catch (e) { err.textContent = song.message(e); }
    pick.disabled = false; draw();
  } });
  const pick = h("button", { type: "button", class: "btn light slim", onclick: () => input.click() }, "");
  const draw = () => {
    const have = song.current();
    status.replaceChildren(...[have ? h("span", { class: "cd-ok" }, icon("check"), t("Lagu telah dimuat naik ({kb} KB)", { kb: Math.round(have.bytes / 1024) })) : h("span", { class: "muted" }, t("Lagu asal Warkah, “Rentak Istana”, dimainkan. Muat naik lagu anda sendiri untuk menukarnya (MP3 atau M4A, kurang 6 MB).")),
      have ? h("button", { type: "button", class: "linkbtn bad", onclick: async () => { err.textContent = ""; try { await song.remove(have); } catch (e) { err.textContent = song.message(e); } draw(); } }, t("Buang")) : null].filter(Boolean));
    pick.textContent = have ? t("Tukar lagu") : t("Pilih lagu");
  };
  draw();
  const node = h("div", { class: "field" }, h("span", { class: "lab" }, t(field.label)), status, pick, input, err);
  return { node, setError: (m) => { err.textContent = m || ""; }, redraw: draw };
}

/**
 * The colour of one figure's outfit: the library's colours as swatches, any colour of the customer's own, and a small picture of the chosen figure in that colour.
 * The picture is recoloured here in the browser with the kit's own function, the same one the card build uses, so what they see is what the card gets.
 * `figure()` says which model is showing (their choice, or the theme's own); `redraw()` is called when it changes.
 */
function outfitField(field, { value, onInput, colours, models, figure }) {
  const node = h("div", { class: "field" });
  const swatches = h("div", { class: "cd-outfits", role: "radiogroup", "aria-label": t(field.label) });
  const canvas = h("canvas", { class: "cd-outfit-view", width: 150, height: 224, role: "img", "aria-label": t("Pratonton warna pakaian") });
  const custom = h("input", { type: "color", class: "cd-outfit-custom", "aria-label": t("Pilih warna sendiri"), value: /^#[0-9a-f]{6}$/i.test(value || "") ? value : "#1F6B4F" });
  let current = value || "";
  let token = 0;
  const show = async () => {
    const mine = ++token;
    const id = figure();
    const entry = models.find((m) => m.id === id);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!entry) return;
    const img = new Image();
    img.src = `/builder/models/${entry.file}`;
    try { await img.decode(); } catch { return; }
    if (mine !== token) return;
    const scale = Math.min(canvas.width / img.naturalWidth, canvas.height / img.naturalHeight);
    const w = Math.round(img.naturalWidth * scale), h2 = Math.round(img.naturalHeight * scale);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, Math.round((canvas.width - w) / 2), 0, w, h2);
    if (!/^#[0-9a-f]{6}$/i.test(current)) return;
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    recolourOutfit(frame.data, current, { width: canvas.width, height: canvas.height, ...recolourOptionsFor(id) });
    ctx.putImageData(frame, 0, 0);
  };
  const pick = (hex) => { current = hex || ""; draw(); onInput(current); void show(); };
  const draw = () => swatches.replaceChildren(
    ...colours.map((c) => h("button", { type: "button", class: `cd-chip cd-outfit${(c.hex || "") === current ? " on" : ""}`, role: "radio", "aria-checked": String((c.hex || "") === current), title: t(c.label), onclick: () => pick(c.hex) },
      c.hex ? h("span", { class: "cd-swatch" }, h("i", { style: `background:${c.hex}` })) : null, h("span", {}, t(c.label)))),
    h("label", { class: "cd-chip cd-outfit" }, h("span", {}, t("Warna sendiri")), custom));
  custom.addEventListener("input", () => { current = custom.value.toUpperCase(); draw(); void show(); });
  custom.addEventListener("change", () => onInput(current));
  draw(); void show();
  node.append(h("span", { class: "lab" }, t(field.label)), field.help ? h("span", { class: "muted cd-hint" }, t(field.help)) : null, h("div", { class: "cd-outfit-row" }, canvas, swatches));
  return { node, setError() {}, redraw: () => void show() };
}

const RENDERERS = { text, url: text, longtext, lines, number, select, list, palette: paletteField, model: modelField, outfit: outfitField, face: faceField, venueArt: venueArtField, parents: parentsField, dressColors: dressColorsField, song: songField };

/** The control for a field, or null for kinds the screen draws itself (theme, toggles, images). */
export function renderField(field, args) {
  const make = RENDERERS[field.kind];
  return make ? make(field, args) : null;
}
