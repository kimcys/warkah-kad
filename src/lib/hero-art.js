// The home page hero's pictures (option C): 3D objects floating around the headline and Dovi flying in. The same file in Warkah Kad
// and Warkah Kenang (src/lib/hero-art.js in both, with src/hero-art.css | src/styles/hero-art.css: change them together).
//
// Purely decorative (aria-hidden, no pointer events), drawn behind the headline. Each object bobs on its own rhythm and drifts a little
// as the page scrolls; with reduced motion everything stands still. Dovi is a small still picture first; the moving one (about 400 KB)
// loads only after the page has finished loading, and only while the hero is on screen.
//
// items: [{ src, small?, priority?, wide: [left %, top %, width px at 1440 wide, turn °], narrow?: [left %, "top" | "bottom", px from that edge, width px] }]
//   wide is for screens 1100 px and up (top % of the hero), narrow for smaller ones; an object with no narrow place is left out there.
//   src is 400 px square; small (optional) the same picture 200 px square, which phones get through srcset/sizes. priority "high"
//   marks the picture that is the page's largest above the fold (fetchpriority). Objects with no narrow place load lazily, so a phone,
//   which hides them, never downloads them.
// dovi:  { still, stillSmall?, moving, movingSmall?, wide: [...], narrow: [...] } (movingSmall: the 256 px animation for screens under 1100 px) in the same shape; the still is fetched with high priority.
//   The moving Dovi (about 190 KB, 130 KB on phones) waits for the page to load and for the visitor's first scroll, tap or key: swapping the picture
//   earlier made it the page's Largest Contentful Paint, seconds after the page was ready.
import { h } from "./dom.js";

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function item({ src, small, priority, wide, narrow }, k, cls = "") {
  const [x, y, w, r = 0] = wide;
  const style = [`--x:${x}%`, `--y:${y}%`, `--w:${w}`, `--r:${r}deg`, `--dur:${(5.2 + (k * 1.37) % 2.6).toFixed(2)}s`, `--delay:${(-(k * 0.83) % 3).toFixed(2)}s`, `--in:${200 + k * 90}ms`];
  if (narrow) { const [nx, edge, d, nw] = narrow; style.push(`--nx:${nx}%`, `--nw:${nw}`, edge === "bottom" ? `--nb:${d}px` : `--nt:${d}px`); }
  // drawn width: narrow calc(nw * min(1.5px, 100vw / 390)), wide calc(w * min(.92px, 100vw / 1565)) (src/hero-art.css in Kad, src/styles/hero-art.css in Kenang)
  const across = (n, px, perVw) => `min(${Math.round(n * px)}px, ${(n / perVw).toFixed(2)}vw)`;
  const sizes = small ? `${narrow ? `(max-width: 1099px) ${across(narrow[3], 1.5, 3.9)}, ` : ""}${across(w, 0.92, 15.65)}` : null;
  // srcset and sizes before src: an image starts loading when src is set, so a phone would also fetch the 400 px file
  const img = h("img", { srcset: small ? `${small} 200w, ${src} 400w` : null, sizes, src, alt: "", width: 400, height: 400, decoding: "async", draggable: "false",
    loading: narrow ? "eager" : "lazy", fetchpriority: priority || "auto" });
  return h("span", { class: `ha-item${narrow ? "" : " ha-wide-only"}${narrow?.[1] === "bottom" ? " ha-from-bottom" : ""}${cls}`, style: style.join(";"), "data-depth": String(0.04 + (k % 4) * 0.035) }, img);
}

export function heroArt({ items, dovi }) {
  const doviEl = dovi ? item({ src: dovi.still, small: dovi.stillSmall, priority: "high", wide: dovi.wide, narrow: dovi.narrow }, items.length, " ha-dovi") : null;
  const el = h("div", { class: "ha", "aria-hidden": "true" }, ...items.map((x, k) => item(x, k)), doviEl);
  const stops = [];
  if (!reduced() && typeof window !== "undefined") {
    // the drift: each object moves at its own share of the scroll (the bobbing pauses while the hero is off screen)
    const parts = [...el.querySelectorAll(".ha-item")];
    let frame = 0, visible = true;
    const paint = () => { frame = 0; const y = Math.min(window.scrollY, 1200); for (const p of parts) p.style.setProperty("--py", `${(-y * +p.dataset.depth).toFixed(1)}px`); };
    const onScroll = () => { if (!el.isConnected) { el.cleanup(); return; } if (!frame) frame = requestAnimationFrame(paint); };   // a page that has gone stops itself
    addEventListener("scroll", onScroll, { passive: true });
    stops.push(() => { removeEventListener("scroll", onScroll); cancelAnimationFrame(frame); });
    if (typeof IntersectionObserver === "function") {
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; el.classList.toggle("ha-paused", !visible); });
      requestAnimationFrame(() => io.observe(el));
      stops.push(() => io.disconnect());
    }
    // Dovi starts flying once everything else has loaded and the visitor has scrolled, tapped or pressed a key (the browser stops
    // measuring Largest Contentful Paint at the first input, so the swap no longer counts as the page's main picture arriving late)
    if (doviEl && dovi.moving) {
      const fly = () => {
        if (!el.isConnected || !visible) return;
        const next = new Image();
        const moving = dovi.movingSmall && typeof matchMedia === "function" && matchMedia("(max-width: 1099px)").matches ? dovi.movingSmall : dovi.moving;
        next.onload = () => { const img = doviEl.querySelector("img"); if (img?.isConnected) { img.removeAttribute("srcset"); img.removeAttribute("sizes"); img.src = moving; } };
        next.src = moving;
      };
      const inputs = ["scroll", "pointerdown", "keydown"];
      const offInput = () => inputs.forEach((type) => removeEventListener(type, onInput));
      const onInput = () => { offInput(); setTimeout(fly, 600); };
      const start = () => inputs.forEach((type) => addEventListener(type, onInput, { once: true, passive: true }));
      if (document.readyState === "complete") start(); else { addEventListener("load", start, { once: true }); stops.push(() => removeEventListener("load", start)); }
      stops.push(offInput);
    }
  }
  el.cleanup = () => stops.forEach((f) => f());
  return el;
}
