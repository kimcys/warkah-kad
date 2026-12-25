// Small pieces the staff screen's tabs share (src/screens/staff*.js): money and dates the Malaysian way, product names, and the plain
// HTML/SVG charts (no chart library). Charts are one ink, a grey for "the rest", and the danger red only for failures; every mark has a
// tooltip and the numbers are always written beside it, so nothing is read from colour alone.
import { h } from "./dom.js";
import { t, getLang } from "./i18n.js";

const MYT = 8 * 3_600_000;
const DAY = 86_400_000;
const locale = () => ({ en: "en-MY", zh: "zh-MY", ta: "ta-MY" })[getLang()] || "ms-MY";

export const RM = (sen) => "RM" + ((sen || 0) / 100).toLocaleString("en-MY", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const num = (n) => Number(n || 0).toLocaleString("en-MY");
export const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
/** A timestamp as "8 Jan" (or "8 Jan 2026" outside this year), Malaysian time. */
export function fmtDate(ms, withYear = false) {
  if (!ms) return "";
  const d = new Date(ms);
  const sameYear = new Date(ms + MYT).getUTCFullYear() === new Date(Date.now() + MYT).getUTCFullYear();
  return d.toLocaleDateString(locale(), { day: "numeric", month: "short", ...(withYear || !sameYear ? { year: "numeric" } : {}), timeZone: "Asia/Kuala_Lumpur" });
}
/** A bucket label of the stats: YYYY-MM-DD as "8 Jan", YYYY-MM as "Jan 2027". */
export function fmtBucket(label) {
  if (/^\d{4}-\d{2}$/.test(label)) return new Date(label + "-15T00:00:00Z").toLocaleDateString(locale(), { month: "short", year: "numeric", timeZone: "UTC" });
  return new Date(label + "T00:00:00Z").toLocaleDateString(locale(), { day: "numeric", month: "short", timeZone: "UTC" });
}
/** "today", "2 days ago", "3 weeks ago". */
export function ago(ms, now = Date.now()) {
  const d = Math.floor((now - ms) / DAY);
  if (d <= 0) return t("hari ini");
  if (d === 1) return t("semalam");
  if (d < 14) return t("{n} hari lalu", { n: d });
  if (d < 60) return t("{n} minggu lalu", { n: Math.floor(d / 7) });
  return t("{n} bulan lalu", { n: Math.floor(d / 30) });
}

export const PRODUCT = { digital: "Kad laman web", card: "Kad laman web", pdf: "PDF", video: "Video gerak", print: "Kad bercetak" };
export const productName = (k) => t(PRODUCT[k] || k);
export const tierName = (k) => (k === "full" ? "Premium" : k === "custom" ? t("Reka Khas") : "Asas");
export const LANGS = { ms: "Bahasa Melayu", en: "English", zh: "中文", ta: "தமிழ்" };

const SVG = "http://www.w3.org/2000/svg";
export function s(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const kid of kids) if (kid != null) el.append(kid);
  return el;
}
const tip = (text) => s("title", {}, text);

/** Columns over time (one series, ink). `labels` are the stats' bucket labels; `fmt` writes a value. */
export function columns(values, labels, label, fmt = num) {
  const max = Math.max(1, ...values), w = 100 / Math.max(1, values.length);
  const svg = s("svg", { viewBox: "0 0 100 40", preserveAspectRatio: "none", class: "stf-bars", role: "img", "aria-label": label });
  values.forEach((v, i) => {
    const bh = v ? Math.max(1.2, (v / max) * 38) : 0.6;
    svg.append(s("rect", { x: i * w + w * 0.15, y: 40 - bh, width: w * 0.7, height: bh, rx: Math.min(0.6, w * 0.2), class: v ? null : "zero" }, tip(`${fmtBucket(labels[i])}: ${fmt(v)}`)));
  });
  return h("div", { class: "stf-cols" }, svg,
    h("div", { class: "stf-axis", "aria-hidden": "true" }, h("span", {}, fmtBucket(labels[0])), h("span", {}, t("tertinggi {v}", { v: fmt(max === 1 && !values.some(Boolean) ? 0 : Math.max(...values)) })), h("span", {}, fmtBucket(labels.at(-1)))));
}

/**
 * Horizontal bars, one per row: [{ label, value, part?, note? }]. `part` (drawn darker inside the bar) is a share of the value, e.g. paid of created.
 * The value (and the part) is written at the end of the row.
 */
export function hbars(rows, { fmt = num, partLabel = "", max: maxIn } = {}) {
  const max = maxIn ?? Math.max(1, ...rows.map((r) => r.value));
  return h("div", { class: "stf-hbars", role: "list" }, ...rows.map((r) => h("div", { class: "stf-hbar", role: "listitem", title: `${r.label}: ${fmt(r.value)}${r.part != null ? ` · ${partLabel} ${fmt(r.part)}` : ""}` },
    h("span", { class: "stf-hbar-l" }, r.label),
    h("span", { class: `stf-hbar-t${r.part != null ? " two" : ""}` },
      h("i", { style: `width:${(r.value / max) * 100}%` }),
      r.part != null ? h("b", { style: `width:${(r.part / max) * 100}%` }) : null),
    h("span", { class: "stf-hbar-v" }, fmt(r.value), r.part != null ? h("small", {}, ` · ${partLabel} ${fmt(r.part)}`) : null, r.note ? h("small", {}, ` · ${r.note}`) : null))));
}

/** One bar split into parts: [{ label, value, cls }] (cls: ok, bad, rest), with a legend that carries the numbers. */
export function split(parts, label) {
  const total = parts.reduce((a, p) => a + p.value, 0);
  return h("div", { class: "stf-split" },
    h("div", { class: "stf-split-bar", role: "img", "aria-label": label },
      ...(total ? parts.filter((p) => p.value).map((p) => h("i", { class: p.cls, style: `flex:${p.value}`, title: `${p.label}: ${p.value} (${pct(p.value, total)})` })) : [h("i", { class: "none", style: "flex:1" })])),
    h("ul", { class: "stf-legend" }, ...parts.map((p) => h("li", {}, h("i", { class: p.cls, "aria-hidden": "true" }), h("span", {}, p.label), h("b", {}, `${num(p.value)} · ${pct(p.value, total)}`)))));
}

export const kpi = (value, label, sub = "") => h("div", { class: "stf-kpi" }, h("strong", {}, value), h("span", {}, label), sub ? h("small", {}, sub) : null);
export const panel = (title, note, ...kids) => h("section", { class: "stf-panel" }, h("div", { class: "stf-chart-head" }, h("b", {}, title), note ? h("span", { class: "muted" }, note) : null), ...kids);

/** A row of pressable filter chips; `onPick(key)` when one is chosen. [{ key, label, n }] */
export function chips(items, current, onPick, label) {
  return h("div", { class: "chips stf-chips", role: "group", "aria-label": label }, ...items.map((x) => h("button", { type: "button", class: "chip", "aria-pressed": String(x.key === current), onclick: () => onPick(x.key) },
    x.label, x.n != null ? h("small", {}, String(x.n)) : null)));
}

/** A loading line, an error line. */
export const loadingLine = () => h("div", { class: "loading", role: "status" }, h("span", { class: "spinner", "aria-hidden": "true" }), t("Memuatkan…"));
export const errorLine = (text, retry) => h("div", { class: "stf-none" }, h("span", {}, text), retry ? h("button", { type: "button", class: "btn light slim", onclick: retry }, t("Cuba lagi")) : null);
