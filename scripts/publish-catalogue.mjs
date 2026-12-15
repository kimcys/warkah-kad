// Publishes the design catalogue (public/builder/catalog) for the deployed site.
// The catalogue is made from the engine's design-export/, which is git-ignored and lives on the laptop only, so the GitHub deploy
// cannot make it. This script regenerates it (npm run sync:builder), packs it into one tar file and uploads that file as the
// kad-catalogue.tar asset of the kad-catalogue release in the private warkah-engine repository, replacing the previous one.
// The engine's deploy job (warkah-engine .github/workflows/test.yml) unpacks it into public/builder/catalog before building Kad.
// Run it whenever the design export changes:  npm run catalogue:publish   (needs the GitHub CLI, signed in)
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = "kimcys/warkah-engine";
const TAG = "kad-catalogue";
const ASSET = "kad-catalogue.tar";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const engine = process.env.WARKAH_ENGINE ? resolve(process.env.WARKAH_ENGINE) : resolve(root, "..", "warkah-engine");
const catalog = join(root, "public", "builder", "catalog");
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: "inherit", ...opts });

if (!existsSync(join(engine, "design-export", "card-intro", "catalog-data.js"))) {
  console.error(`✘ ${engine}/design-export/card-intro/catalog-data.js not found: the catalogue is made from the engine's design export.`);
  process.exit(1);
}
run("node", [join(root, "scripts", "sync-builder-assets.mjs")]);
const index = JSON.parse(readFileSync(join(catalog, "index.json"), "utf8"));
if (!index.designs?.length) { console.error("✘ the regenerated catalogue lists no designs"); process.exit(1); }

const work = mkdtempSync(join(tmpdir(), "kad-catalogue-"));
try {
  const tar = join(work, ASSET);
  // The pictures and videos are already compressed: a plain tar is as small and quicker to unpack.
  run("tar", ["-cf", tar, "-C", catalog, "."], { env: { ...process.env, COPYFILE_DISABLE: "1" } });
  console.log(`packed ${index.designs.length} designs, ${(statSync(tar).size / 1048576).toFixed(0)} MB`);
  try {
    execFileSync("gh", ["release", "view", TAG, "--repo", REPO], { stdio: "ignore" });
  } catch {
    run("gh", ["release", "create", TAG, "--repo", REPO, "--latest=false", "--title", "Kad design catalogue",
      "--notes", "The design catalogue the Kad deploy unpacks into public/builder/catalog. Replaced by `npm run catalogue:publish` in warkah-kad."]);
  }
  run("gh", ["release", "upload", TAG, tar, "--repo", REPO, "--clobber"]);
  console.log(`✔ published ${ASSET} to ${REPO} release ${TAG}. The next Kad deploy ships it (or run the engine's Test workflow now).`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
