// Scroll motion for the public pages, the same file in Warkah Kad and Warkah Kenang (src/lib/scroll-motion.js in both: change them
// together). Three things:
//  - blocks: a heading, a lead or a panel fades in and rises 64 px (from 97 % size) the first time it comes on screen;
//  - groups: a row of cards comes in one card after another, 110 ms apart (at most six steps, so a long row never drags);
//  - drift: a picture moves up to 36 px against the scroll while it is on screen, on wide screens only.
// Nothing is hidden by the stylesheet: only this script holds a block back, and only blocks still below the fold when the page
// opens; each rises once 12 % of the window is past its top edge. With reduced motion, or without
// IntersectionObserver or the Web Animations API, nothing moves at all. Returns a stop function for when the page goes.

const EASE = "cubic-bezier(.16,1,.3,1)";              // a quick start that settles slowly
const RISE = { distance: 64, scale: .97, duration: 1000, step: 110 };

export function scrollMotion(root, { blocks = "", groups = "", drift = "", amount = 36 } = {}) {
  if (!root || typeof window === "undefined") return () => {};
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduce.matches || typeof IntersectionObserver !== "function" || typeof Element.prototype.animate !== "function") return () => {};

  // Waiting blocks are held low and clear (inline, set by this script only, so without the script nothing is ever hidden), then
  // rise into place once a little of them is on screen.
  const waiting = new Set();
  const hold = (el) => { el.style.opacity = "0"; el.style.translate = `0 ${RISE.distance}px`; el.style.scale = String(RISE.scale); waiting.add(el); };
  const free = (el) => { el.style.opacity = ""; el.style.translate = ""; el.style.scale = ""; waiting.delete(el); };
  const playing = new Set();
  const play = (el) => {
    const items = groups && el.matches(groups) ? [...el.children] : [el];
    items.forEach((item, i) => {
      const a = item.animate([
        { opacity: 0, translate: `0 ${RISE.distance}px`, scale: String(RISE.scale) },
        { opacity: 1, translate: "0 0", scale: "1" }
      ], { duration: RISE.duration, delay: Math.min(i, 6) * RISE.step, easing: EASE, fill: "both" });
      playing.add(a);
      const done = () => { playing.delete(a); free(item); a.cancel(); };   // release the held styles first, so nothing flickers
      a.finished.then(done, () => free(item));
    });
  };
  const pending = new Set();
  const reveal = (el) => { if (!pending.delete(el)) return; seen.unobserve(el); play(el); };
  const seen = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) reveal(e.target); }), { threshold: 0, rootMargin: "0px 0px -12% 0px" });
  // a fast jump can carry a small block past the window between two frames: catch anything already passed or in view
  const sweep = () => { const h = window.innerHeight; for (const el of pending) if (el.getBoundingClientRect().top < h * .88) reveal(el); };

  // the pictures that drift: only those on screen are moved, on the frame after a scroll
  const wide = window.matchMedia("(min-width: 900px)");
  const onScreen = new Set();
  const near = new IntersectionObserver((entries) => entries.forEach((e) => (e.isIntersecting ? onScreen.add(e.target) : onScreen.delete(e.target))), { rootMargin: "120px 0px" });
  let frame = 0;
  const move = () => {
    frame = 0;
    sweep();
    const h = window.innerHeight;
    for (const el of onScreen) {
      if (!wide.matches) { el.style.translate = ""; continue; }
      const r = el.getBoundingClientRect();
      const offset = Math.max(-1, Math.min(1, (r.top + r.height / 2 - h / 2) / h));   // -1 above the middle of the window … 1 below it
      el.style.translate = `0 ${(-offset * amount).toFixed(1)}px`;
    }
  };
  const onScroll = () => { if (!root.isConnected) return stop(); if (!frame) frame = requestAnimationFrame(move); };   // the page has gone: let go

  let started = false;
  const start = requestAnimationFrame(() => requestAnimationFrame(() => {   // after the page has laid out and any #section jump
    started = true;
    const h = window.innerHeight;
    const selector = [blocks, groups].filter(Boolean).join(",");
    if (selector) for (const el of root.querySelectorAll(selector)) {
      if (groups && el.parentElement?.closest(groups)) continue;        // a card inside a row: the row plays it
      if (el.getBoundingClientRect().top < h) continue;                 // already seen when the page opened: leave it be
      for (const item of groups && el.matches(groups) ? el.children : [el]) hold(item);
      pending.add(el); seen.observe(el);
    }
    if (drift) for (const el of root.querySelectorAll(drift)) near.observe(el);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    onScroll();
  }));

  const stop = () => {
    cancelAnimationFrame(start); cancelAnimationFrame(frame);
    seen.disconnect(); near.disconnect();
    if (started) { window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", onScroll); }
    pending.clear();
    for (const a of playing) a.finish();
    for (const el of [...waiting]) free(el);                            // nothing stays hidden once the motion stops
    for (const el of onScreen) el.style.translate = "";
  };
  reduce.addEventListener?.("change", stop, { once: true });
  return stop;
}
