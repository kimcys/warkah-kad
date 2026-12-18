// The home page hero's pictures (option C): 3D objects floating around the headline and Dovi flying in. The same file in Warkah Kad
// and Warkah Kenang (src/lib/hero-art.js in both, with src/hero-art.css | src/styles/hero-art.css: change them together).
//
// Purely decorative (aria-hidden, no pointer events), drawn behind the headline. Each object bobs on its own rhythm and drifts a little
// as the page scrolls; with reduced motion everything stands still. Dovi is a small still picture first; the moving one (about 400 KB)
// loads only after the page has finished loading, and only while the hero is on screen.
//
// items: [{ src, wide: [left %, top %, width px at 1440 wide, turn °], narrow?: [left %, "top" | "bottom", px from that edge, width px] }]
//   wide is for screens 1100 px and up (top % of the hero), narrow for smaller ones; an object with no narrow place is left out there.
// dovi:  { still, moving, wide: [...], narrow: [...] } in the same shape.
import { h } from "./dom.js";

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function item({ src, wide, narrow }, k, cls = "") {
  const [x, y, w, r = 0] = wide;
  const style = [`--x:${x}%`, `--y:${y}%`, `--w:${w}`, `--r:${r}deg`, `--dur:${(5.2 + (k * 1.37) % 2.6).toFixed(2)}s`, `--delay:${(-(k * 0.83) % 3).toFixed(2)}s`, `--in:${200 + k * 90}ms`];
  if (narrow) { const [nx, edge, d, nw] = narrow; style.push(`--nx:${nx}%`, `--nw:${nw}`, edge === "bottom" ? `--nb:${d}px` : `--nt:${d}px`); }
  const img = h("img", { src, alt: "", width: 400, height: 400, decoding: "async", draggable: "false", fetchpriority: "low" });
  return h("span", { class: `ha-item${narrow ? "" : " ha-wide-only"}${narrow?.[1] === "bottom" ? " ha-from-bottom" : ""}${cls}`, style: style.join(";"), "data-depth": String(0.04 + (k % 4) * 0.035) }, img);
}

export function heroArt({ items, dovi }) {
  const doviEl = dovi ? item({ src: dovi.still, wide: dovi.wide, narrow: dovi.narrow }, items.length, " ha-dovi") : null;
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
    // Dovi starts flying once everything else has loaded
    if (doviEl && dovi.moving) {
      const start = () => setTimeout(() => {
        if (!el.isConnected || !visible) return;
        const next = new Image();
        next.onload = () => { const img = doviEl.querySelector("img"); if (img?.isConnected) img.src = dovi.moving; };
        next.src = dovi.moving;
      }, 600);
      if (document.readyState === "complete") start(); else { addEventListener("load", start, { once: true }); stops.push(() => removeEventListener("load", start)); }
    }
  }
  el.cleanup = () => stops.forEach((f) => f());
  return el;
}
