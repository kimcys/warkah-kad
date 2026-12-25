# Warkah Kad

Customers build their own digital wedding invitation: choose a theme, palette and models, fill in the details, see a full preview of **their own** card, and publish it at `https://<card host>/<slug>/`.

This is a product of its own. It shares nothing with Warkah Kenang (the guest memory wall): separate repo, Worker, database, bucket, sign-in and domain.

## What is here

| Folder | What |
|---|---|
| `src/` | The site (Vite, plain JS): the landing page (`/`), sign-in and the builder (`/app/cards`). |
| `api/` | The Worker (Hono, D1, R2): sign-in, the card API, build jobs, preview and card serving, daily cleanup. |
| `scripts/` | `sync-builder-assets.mjs` (brings the theme pictures from the engine), `builder-walk.mjs` (a scripted walk in headless Chrome). |

## The engine is private

Cards are built from `warkah-engine`, which is **never shared with customers**. This repo only uses:

- the **card kit** (`file:../warkah-engine/kit`): form steps, rules, converters, sanitiser, catalogue. Rebuild it in the engine with `npm run kit`.
- generated pictures (theme thumbnails, models, instant previews), copied by `npm run sync:builder` into `public/builder` and `public/preview` (git-ignored).
- the **build server** (`npm run build-server` in the engine): a pull worker that asks this Worker for jobs (`POST /api/build/claim`), builds the preview or the real card, and uploads the files. It authenticates with `BUILD_SECRET`; set `KAD_URL` to this site's address.

## Develop

```
npm install && npm --prefix api install
cp api/.dev.vars.example api/.dev.vars
npm --prefix api run migrate:local
npm run build                  # the Worker serves ../dist
npm --prefix api run dev       # http://localhost:8787
npm --prefix api test          # API and front-end logic tests
```

`npm run dev` (Vite, port 5180) proxies `/api` to the Worker. In development the card host is `localhost` (`CARD_HOST` in `.dev.vars`), so a published card is at `http://localhost:8787/<slug>/`. `wrangler dev` runs with `--local-upstream` for that reason (otherwise it rewrites the host to the production route's).

Sign-in codes are printed in the Worker's log while `EMAIL_MODE=fake`.

Until payment is online, an admin activates a card: `npm --prefix api run make-admin -- you@example.com`, then `PATCH /api/admin/cards/:id {"paid": true, "tier": "full"}`.

## Live card updates

A published card is a static build, so an engine or theme fix does not reach it by itself. The build server sends a fingerprint of the engine (`scripts/engine-version.mjs`, a hash of `src/`, `public/core` and the build's dependencies) with every call; a published card records the fingerprint it was built with (`cards.live_engine`). In `/app/admin` the panel at the top shows how many live cards were built by an older engine, with one button, "Kemas kini kad terbit" (`POST /api/admin/live/refresh`), that queues a rebuild for each.

- Only a card with no unpublished changes is rebuilt, exactly as it is (from the version its customer approved). A card edited since publishing is skipped and gets the new engine when its customer next publishes.
- A rebuild builds under a new job prefix and switches over when done, so the card never goes offline; a failed rebuild changes nothing.
- A rebuild is invisible to the customer (`card_jobs.refresh = 1` is left out of their publish status), and it never puts back online a card that was unpublished while it waited.

## Settings

One place each, so moving to `kad.warkah.com.my` is a settings change:

- `PUBLIC_ORIGIN` and the route in `api/wrangler.toml`: the site.
- `CARD_HOST` in `api/wrangler.toml`: where published cards are served (may be the same host). Keep in step with `CARD_DOMAIN` in the engine (`src/lib/system-fields.js`).

## Done, and not done yet

Done:
- Deployed on Cloudflare (`kad.warkah.com.my`, `npm run deploy`; a staging copy with `--env staging`): D1, R2 with an hourly backup to `warkah-backups`, and the build server as a Cloudflare container (`Builder`, from `../warkah-engine/Dockerfile`), woken by the Worker while there are jobs.
- Online payment through CHIP (FPX, cards, DuitNow QR, e-wallets) for the website packages, the PDF, the printed cards and the motion video, read back from CHIP before anything is marked paid. Without CHIP keys the pay panel offers ordering by e-mail. `PAYMENT_MODE=fake` and `EMAIL_MODE=fake` work on a local site only (`api/src/lib/local.ts`).
- The privacy notice, the terms and the refund policy (`/privasi`, `/terma`, `/terma/bayaran-balik`), linked from the footer, the sign-in and the pay panel.
- The site in Bahasa Malaysia, English, 中文 and தமிழ், the guides and tools included.
- The staff screen at `/app/admin` (a second factor, `ADMIN_TOTP_KEYS`): find a card, set its package and add-ons, send drafts and record approvals, upload the PDF or the video, record posting.
- Published cards have the app's not-found page (a real 404) for an address with no card, and security headers (`frame-ancestors 'self'`, `X-Frame-Options`); previews are sandboxed.

Not done yet:
- Production secrets that still need their real values: `GUEST_KEYS`, the live CHIP keys (`CHIP_SECRET_KEY`, `CHIP_BRAND_ID`), `ADMIN_TOTP_KEYS`.
- Print shipping rates (`shared/print-prices.js`) are placeholders.
- Cloudflare's SSL/TLS setting for the zone (Full (strict), Always Use HTTPS).
- A script policy (`script-src`) for published cards: they run inline scripts and load Firebase, Google Fonts and the map and music hosts, so it needs testing against every theme first.
- A review of the Chinese and Tamil text by native speakers.
