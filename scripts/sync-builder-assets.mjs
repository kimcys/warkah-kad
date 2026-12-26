// Brings what the invitation builder shows from warkah-engine into public/ (git-ignored, regenerated on every dev and build):
//   public/builder/thumbnails/<theme>/*.webp   the theme chooser's photos          (engine: npm run thumbnails)
//   public/builder/models/<id>.webp            the groom and bride figures         (engine: models/)
//   public/preview/<theme>-<lang>/             the instant design previews         (engine: npm run previews)
// The engine repository is a sibling folder and stays private: only these generated files are copied, never its source.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const engine = process.env.WARKAH_ENGINE ? resolve(process.env.WARKAH_ENGINE) : resolve(root, "..", "warkah-engine");
if (!existsSync(engine)) { console.warn(`! builder assets skipped: ${engine} not found (set WARKAH_ENGINE)`); process.exit(0); }

const copy = (from, to, label, filter) => {
  if (!existsSync(from)) { console.warn(`! ${label}: ${from} not found (run the engine's script first)`); return; }
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true, filter });
  console.log(`✔ ${label}`);
};
copy(join(engine, "samples", "thumbnails"), join(root, "public", "builder", "thumbnails"), "builder thumbnails");
// Published cards link directly to these shared JPEGs, independent of the local video export.
copy(join(engine, "src", "link-previews"), join(root, "public", "builder", "link-previews"), "design link previews");
copy(join(engine, "models"), join(root, "public", "builder", "models"), "builder models", (src) => !src.endsWith(".json") && !src.endsWith(".md"));
copy(join(engine, "previews"), join(root, "public", "preview"), `builder previews (${existsSync(join(engine, "previews")) ? readdirSync(join(engine, "previews"), { withFileTypes: true }).filter((entry) => entry.isDirectory()).length : 0} cards)`);
// Each sample's Papan RSVP in the Warkah Kad look, the same as a live card's (api/src/lib/card-app.ts BOARD_LOOK): the stylesheet and a white phone bar.
{
  const dir = join(root, "public", "preview");
  let boards = 0;
  for (const entry of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []) {
    const file = join(dir, entry.name, "admin", "index.html");
    if (!entry.isDirectory() || !existsSync(file)) continue;
    const page = readFileSync(file, "utf8");
    if (page.includes("/brand/pwa/board.css")) continue;
    writeFileSync(file, page.replace(/<meta name="theme-color" content="[^"]*"/, '<meta name="theme-color" content="#ffffff"')
      .replace("</head>", '<link rel="stylesheet" href="/brand/pwa/board.css?v=2"></head>'));
    boards++;
  }
  console.log(`✔ sample boards in the Warkah Kad look (${boards})`);
}

// The public catalogue uses the engine's animated artwork export, joined to the kit by theme key.
//   public/builder/catalog/index.json                   [{ code, name, family, theme }] in the export's order
//   public/builder/catalog/screens/<theme>.jpg|.mp4      the rounded phone still and its six-second silent loop (1080 x 2334)
//   public/builder/catalog/films/<code>-<hash>.mp4      the silent 30 s Video gerak for the round badge (432 x 768)
//   public/builder/catalog/films/<code>-<hash>.hd.mp4   the same film with its music for the large player (720 x 1280)
//   public/builder/catalog/films/<code>-<hash>.jpg      the badge's still (the finished cover) until its tile is active
//   public/builder/catalog/showcase/<code>-<hash>.mp4     the card showcase (phone and every screen), a silent 360 x 360 loop for the
//                                                         square at the bottom left of the tile (engine design-export/card-showcase/make_tiles.py)
//   public/builder/catalog/showcase/<code>-<hash>.hd.mp4  the same loop at 1080 x 1080 for the large player
//   public/builder/catalog/showcase/<code>-<hash>.jpg     the square's still until the tile is active
//   public/builder/catalog/media/<theme>-poster.webp     the front/back miniature for the poster circle (288 x 192)
//   public/builder/catalog/media/<theme>.jpg             the 1080 x 1920 still (landing looks, editor sample)
//   public/builder/catalog/posters/<code>.jpg            the original front/back poster
// The export is git-ignored in the engine; without it the site falls back to the kit's theme thumbnails.
{
  const intro = join(engine, "design-export", "card-intro");
  const posters = join(engine, "design-export", "card-posters");   // <code>.jpg, straight in the folder (was card-posters/posters/ until 26 Dec 2026)
  const out = join(root, "public", "builder", "catalog");
  const manifest = join(intro, "catalog-data.js");
  if (!existsSync(manifest)) console.warn(`! catalogue skipped: ${manifest} not found (the export lives in the engine's design-export/)`);
  else {
    const { runInNewContext } = await import("node:vm");
    const source = readFileSync(manifest, "utf8");
    const designs = runInNewContext(`${source}\n;catalogDesigns`, {});
    // the family names and stage tones are declared at the top of the export's catalog.js
    const families = runInNewContext(`${readFileSync(join(intro, "catalog.js"), "utf8").match(/const families = \{[\s\S]*?\n\};/)[0]}\n;families`, {});
    // Only switch to films as a complete set. CI can also use the previously published catalogue.
    const clipsDir = join(engine, "design-export", "motion-film", "catalogue");
    const clipsIndex = join(clipsDir, "clips.json");
    const clips = existsSync(clipsIndex) ? JSON.parse(readFileSync(clipsIndex, "utf8")) : null;
    // the sharper copy with music for the large player; optional (the player falls back to the small copy)
    const hdIndex = join(clipsDir, "clips-hd.json");
    const hd = clips && existsSync(hdIndex) ? JSON.parse(readFileSync(hdIndex, "utf8")) : {};
    const stillIndex = join(clipsDir, "clips-poster.json");
    const stills = clips && existsSync(stillIndex) ? JSON.parse(readFileSync(stillIndex, "utf8")) : {};
    // the square card-showcase loops; optional per design (a design without one shows no square)
    const showDir = join(engine, "design-export", "card-showcase", "tiles");
    const readJson = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {});
    const shows = readJson(join(engine, "design-export", "card-showcase", "tiles.json"));
    const showHd = readJson(join(engine, "design-export", "card-showcase", "tiles-hd.json"));
    const showStills = readJson(join(engine, "design-export", "card-showcase", "tiles-still.json"));
    if (clips) {
      for (const { code } of designs) {
        const file = clips[code];
        if (!file?.startsWith(code + "-") || !/^[A-Z][0-9]+-[a-f0-9]{16}\.mp4$/.test(file) || !existsSync(join(clipsDir, file))) {
          throw new Error(`Missing film for ${code}. Run catalogue_clips.py before syncing Kad.`);
        }
      }
    }
    rmSync(out, { recursive: true, force: true });
    for (const dir of ["screens", "media", "posters"]) mkdirSync(join(out, dir), { recursive: true });
    if (clips) mkdirSync(join(out, "films"), { recursive: true });
    if (Object.keys(shows).length) mkdirSync(join(out, "showcase"), { recursive: true });
    const missing = [];
    const put = (from, to) => (existsSync(from) ? cpSync(from, to) : missing.push(from.replace(engine, "engine")));
    for (const d of designs) {
      if (clips) put(join(clipsDir, clips[d.code]), join(out, "films", clips[d.code]));
      if (hd[d.code]) put(join(clipsDir, hd[d.code]), join(out, "films", hd[d.code]));
      if (stills[d.code]) put(join(clipsDir, stills[d.code]), join(out, "films", stills[d.code]));
      if (shows[d.code]) put(join(showDir, shows[d.code]), join(out, "showcase", shows[d.code]));
      if (showHd[d.code]) put(join(showDir, showHd[d.code]), join(out, "showcase", showHd[d.code]));
      if (showStills[d.code]) put(join(showDir, showStills[d.code]), join(out, "showcase", showStills[d.code]));
      for (const ext of ["jpg", "mp4"]) put(join(intro, "screens", `${d.theme}.${ext}`), join(out, "screens", `${d.theme}.${ext}`));
      put(join(intro, "media", `${d.theme}.jpg`), join(out, "media", `${d.theme}.jpg`));
      put(join(intro, "media", `${d.theme}-poster.webp`), join(out, "media", `${d.theme}-poster.webp`));
      put(join(posters, `${d.code}.jpg`), join(out, "posters", `${d.code}.jpg`));
    }
    const list = designs.map(({ code, name, family, theme }) => ({ code, name, family, theme, film: clips?.[code], filmHd: hd[code], filmStill: stills[code], showcase: shows[code], showcaseHd: showHd[code], showcaseStill: showStills[code] }));
    writeFileSync(join(out, "index.json"), JSON.stringify({ families: Object.fromEntries(Object.entries(families).map(([k, v]) => [k, { name: v.name, tone: v.tone }])), designs: list }));
    console.log(`✔ catalogue (${list.length} designs${missing.length ? `, ${missing.length} files missing: ${missing.slice(0, 3).join(", ")}…` : ""})`);
  }
}

// ---------- the venue drawings (engine src/themes/_paper/venues): one coloured SVG each, for the builder's "Lukisan tempat" picker ----------
// The card draws them in each theme's own colours; the picker shows one warm watercolour palette so the different kinds are easy to tell apart.
{
  const dir = join(engine, "src", "themes", "_paper", "venues");
  if (!existsSync(dir)) console.warn("! venue drawings skipped: engine venues not found");
  else {
    const out = join(root, "public", "builder", "venues");
    mkdirSync(out, { recursive: true });
    const style = `<style>.venue-art{--v-ink:#4a3b33;--v-sw:1;--v-wall:#fffbf2;--v-roof:#f3c08a;--v-win:#bacbe6;--v-leaf:#a6aa8e;--v-ground:#dde0cc;--v-bloom:#f6a7b8;--v-bloom2:#f7d57a;--v-tiles:#a9b7da;--v-shade:rgba(74,59,51,.11)}
.v-ground{fill:var(--v-ground)}.v-roof{fill:var(--v-roof)}.v-wall{fill:var(--v-wall)}.v-win{fill:var(--v-win)}.v-leaf{fill:var(--v-leaf)}.v-bloom{fill:var(--v-bloom)}.v-bloom2{fill:var(--v-bloom2)}.v-tiles{fill:var(--v-tiles)}.v-shade{fill:var(--v-shade)}.v-pen{fill:var(--v-ink)}
.v-line{fill:none;stroke:var(--v-ink);stroke-width:var(--v-sw);stroke-linecap:round;stroke-linejoin:round}.v-line .v-thin{stroke-width:.6}
.v-hair{fill:none;stroke:var(--v-ink);stroke-width:.5;stroke-linecap:round;stroke-linejoin:round;opacity:.85}.v-rim{stroke-width:.7;stroke-opacity:.45;stroke:var(--v-ink)}</style>`;
    let n = 0;
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".js"))) {
      const id = file.replace(/\.js$/, "");
      try {
        const draw = (await import(join(dir, file))).default;
        const svg = String(draw(id)).replace(/^<svg /, '<svg xmlns="http://www.w3.org/2000/svg" ').replace(/>/, `>${style}`);
        writeFileSync(join(out, `${id}.svg`), svg);
        n++;
      } catch (err) { console.warn(`! venue ${id}: ${err.message}`); }
    }
    console.log(`✔ venue drawings (${n})`);
  }
}

// ---------- the doodle faces (engine src/lib/doodle-faces.js, through the kit): one SVG each, for the landing page's showcase ----------
// The builder draws them inline (so they take the card's colours); the landing page only needs pictures.
{
  const kitIndex = join(engine, "kit", "index.js");
  if (!existsSync(kitIndex)) console.warn("! doodle faces skipped: engine kit not built (npm run kit)");
  else {
    const { DOODLE_FACES, doodleFace } = await import(kitIndex);
    // the greeting of the card's Mempelai page (engine paper.css), embedded so a face plays it once when its picture loads
    const GREET_BRIDE = ".doodle-face{--mempelai-lean:-3deg;--mempelai-glance:-3px}";
    const GREET = `@media (prefers-reduced-motion:no-preference){.doodle-face{transform-origin:50% 84%;overflow:visible;animation:mempelai-greeting 1.38s ease-in-out 140ms both}
.face-pupil{animation:mempelai-glance 1.38s ease-in-out 140ms both}.face-eyes-open{animation:mempelai-eye-rest 1.38s step-end 140ms both}
.face-eyes-closed{animation:mempelai-blink 1.38s step-end 140ms both}.face-mouth-rest{animation:mempelai-mouth-rest 1.38s step-end 140ms both}
.face-mouth-smile{animation:mempelai-smile 1.38s step-end 140ms both}
@keyframes mempelai-greeting { 0%, 100% { transform: none; } 29% { transform: translateY(0.5%) rotate(var(--mempelai-lean, 3deg)); } 39% { transform: translateY(1.4%) rotate(var(--mempelai-lean, 3deg)); } 54% { transform: translateY(-0.7%) rotate(calc(var(--mempelai-lean, 3deg) * -0.4)); } 76% { transform: translateY(0.3%) rotate(calc(var(--mempelai-lean, 3deg) * 0.18)); } }
@keyframes mempelai-glance { 0%, 9%, 66%, 100% { transform: none; } 22%, 46% { transform: translateX(var(--mempelai-glance, 3px)); } }
@keyframes mempelai-eye-rest { 0%, 42%, 100% { visibility: visible; } 33% { visibility: hidden; } }
@keyframes mempelai-blink { 0%, 42%, 100% { visibility: hidden; } 33% { visibility: visible; } }
@keyframes mempelai-mouth-rest { 0%, 78%, 100% { visibility: visible; } 41% { visibility: hidden; } }
@keyframes mempelai-smile { 0%, 78%, 100% { visibility: hidden; } 41% { visibility: visible; } }}`;
    const out = join(root, "public", "builder", "faces");
    mkdirSync(out, { recursive: true });
    for (const f of DOODLE_FACES) {
      const svg = doodleFace(f.id, f.label, true).replace(/^<svg /, '<svg xmlns="http://www.w3.org/2000/svg" style="color:#141414;--face-paper:#fff;--face-tint:#f6c7cf" ')
        .replace(/(<svg[^>]*>)/, `$1<style>${f.who === "bride" ? GREET_BRIDE : ""}${GREET}</style>`);
      writeFileSync(join(out, `${f.id}.svg`), svg);
    }
    console.log(`✔ doodle faces (${DOODLE_FACES.length})`);
  }
}

// ---------- the catalogue's phone stills, sized for the page: screens/<theme>.jpg is 1080 x 2334 and 0.1 to 1.3 MB, shown about 180 px wide ----------
// Each still gets WebP copies at STILL_WIDTHS, named by the JPEG's content hash so they can be cached for good (public/_headers):
//   public/builder/catalog/stills/<theme>-<hash>-<width>.webp
// index.json then says so: stillWidths at the top, stillSet ("<theme>-<hash>") on each design. src/lib/catalog.js uses them as a srcset and keeps the
// JPEG as the src, so a catalogue without them (no sharp, an old published catalogue) shows the JPEGs as before. Runs on whatever catalogue is in
// public/builder/catalog: the laptop's fresh export, or the published one the deploy unpacks (sharp comes from the engine's node_modules there).
{
  const out = join(root, "public", "builder", "catalog");
  const indexFile = join(out, "index.json");
  const STILL_WIDTHS = [240, 360, 480, 720];
  let sharp = null;
  for (const from of [join(root, "package.json"), join(engine, "package.json")]) {
    try { sharp = createRequire(from)("sharp"); break; } catch { /* next */ }
  }
  if (!existsSync(indexFile)) { /* no catalogue: nothing to size */ }
  else if (!sharp) console.warn("! catalogue stills skipped: sharp not found (npm ci in the engine); the JPEGs are shown");
  else {
    const index = JSON.parse(readFileSync(indexFile, "utf8"));
    const dir = join(out, "stills");
    mkdirSync(dir, { recursive: true });
    const keep = new Set();
    let made = 0;
    const jobs = [];
    for (const d of index.designs || []) {
      const src = join(out, "screens", `${d.theme}.jpg`);
      if (!existsSync(src)) { delete d.stillSet; continue; }
      const set = `${d.theme}-${createHash("sha1").update(readFileSync(src)).digest("hex").slice(0, 10)}`;
      d.stillSet = set;
      for (const w of STILL_WIDTHS) {
        const file = join(dir, `${set}-${w}.webp`);
        keep.add(file);
        if (!existsSync(file)) jobs.push(() => sharp(src).resize({ width: w }).webp({ quality: 80, effort: 5 }).toFile(file).then(() => made++));
      }
    }
    // a few at a time: sharp already spreads each picture over the cores
    for (let i = 0; i < jobs.length; i += 8) await Promise.all(jobs.slice(i, i + 8).map((job) => job()));
    for (const f of readdirSync(dir)) if (!keep.has(join(dir, f))) rmSync(join(dir, f));
    index.stillWidths = STILL_WIDTHS;
    writeFileSync(indexFile, JSON.stringify(index));
    console.log(`✔ catalogue stills (${keep.size} WebP, ${made} new)`);
  }
}
