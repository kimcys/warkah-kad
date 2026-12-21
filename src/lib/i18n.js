// Two languages for the site: Bahasa Malaysia (the source text in the code) and English, as in Warkah Kenang. t("Malay text") returns
// the English version when the visitor picked English (src/lib/i18n-en.js); a missing translation falls back to the Malay text.
// Placeholders: t("Hantar semula dalam {n} s", { n: 30 }).
// The choice is kept on this device. It changes the site only: a published invitation keeps the language its couple chose for it.
import { h } from "./dom.js";
import EN from "./i18n-en.js";
import ZH from "./i18n-zh.js";
import TA from "./i18n-ta.js";
const dictionaries={en:EN,zh:ZH,ta:TA};
const supported=["ms","en","zh","ta"];

const KEY = "kad-lang";
let lang = "ms";
try { lang = supported.includes(localStorage.getItem(KEY)) ? localStorage.getItem(KEY) : "ms"; } catch { /* private mode */ }
if (typeof document !== "undefined") document.documentElement.lang = lang; // no document in Node tests that import modules using t()

export const getLang = () => lang;
export function setLang(next) {
  lang = supported.includes(next) ? next : "ms";
  if (typeof document !== "undefined") document.documentElement.lang = lang;
  try { localStorage.setItem(KEY, lang); } catch { /* private mode */ }
}

export function t(ms, vars) {
  let text = lang !== "ms" ? (dictionaries[lang]?.[ms] ?? EN[ms] ?? ms) : ms;
  if (vars) for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, v);
  return text;
}

/** Pick between two texts written side by side, for content kept in both languages (the privacy notice and the terms). */
export const pick = (ms, en) => (lang !== "ms" && en ? en : ms);

/**
 * Changing the language: the page fades out and back in around the swap (opacity only, so nothing moves). Skipped with reduced motion,
 * and the swap always happens even if the animation cannot run.
 */
export function fadeSwap(swap) {
  const app = typeof document !== "undefined" ? document.getElementById("app") : null;
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!app || reduce || typeof app.animate !== "function") { swap(); return; }
  app.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, easing: "ease-out", fill: "forwards" }).finished
    .then(() => { swap(); return app.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: "ease-in" }).finished; })
    .catch(() => swap())
    .finally(() => app.getAnimations().forEach((a) => a.cancel()));
}

/** The BM | EN switch, in the same place as Kenang's: the right of the header, before the account links. The page is drawn again. */
export function langSwitch() {
  return h("div", { class: "lang", role: "group", "aria-label": "Language / Bahasa" },
    [["ms", "BM"], ["en", "EN"],["zh","中文"],["ta","தமிழ்"]].map(([code, label]) =>
      h("button", { type: "button", lang: code, class: lang === code ? "on" : "", "aria-pressed": lang === code ? "true" : "false",
        onclick: () => { if (lang !== code) fadeSwap(() => { setLang(code); window.dispatchEvent(new Event("kad:lang")); }); } }, label)));
}
