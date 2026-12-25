// The invitation builder's cards: rows, views, ownership, and the rules for changing a draft.
// What a valid card is lives in @warkah/card-kit (built from warkah-engine); this file only applies it to the database.
import { supportsCeremony, ADDON_KEYS, KIT_VERSION, THEME_KEYS, draftStatus, htmlToLines, fromIso, effectiveFeatures, eventDayStart, mergePatch, type DraftStatus, type Lang, type TierId } from "@warkah/card-kit";
import { printDetails, printProduct } from "../../../shared/print-details.js";
import type { SessionUser } from "./session";

export function cardLang(card:{lang?:string;locale?:string|null}):Lang {
  const value=card.locale || card.lang;
  return value==="en" || value==="zh" || value==="ta" ? value : "ms";
}

export type Product = "digital" | "pdf" | "print" | "video";
export const PRODUCTS: Product[] = ["digital", "pdf", "print", "video"];
/** Products made from the printed artwork's details only (names and the event): the PDF, printed cards and the motion video. */
export const isPrinted = (product: string | null | undefined) => product === "pdf" || product === "print" || product === "video";

/** A PDF, printed cards or the motion video need only what is printed: the names (Pasangan) and the event (Majlis). No photos, no card address. */
const printFields = new Set(["theme", "couple.groom.full", "couple.groom.short", "couple.bride.full", "couple.bride.short", "date.start", "date.end", "venue.name"]);
export function printStatus(status: DraftStatus) {
  const missing = status.missing.filter((m) => printFields.has(m.path) || m.path.startsWith("host.print."));
  const problems = status.problems.filter((p) => /^(theme|couple\.(first|groom|bride|hashtag)|host\.parents|date|venue\.(name|address)|contacts)\b/.test(p.path));
  return { missing, problems, ready: missing.length === 0 && problems.length === 0 };
}

export interface CardRow {
  id: string;
  owner_user_id: string;
  slug: string;
  lang: Lang;
  locale?: Lang | null;
  tier: TierId;
  product: Product;              // what the card is for: the website, the PDF only, printed cards (migration 0008) or the motion video (0011)
  addons: string;                // JSON array of the add-ons bought on top of the tier
  order_status?: "in_progress" | "completed" | null;
  status: "draft" | "paid" | "live" | "archived";
  draft_json: string;
  draft_version: number;
  kit_version: string;
  preview_version: number | null;
  preview_token: string | null;
  preview_expires: number | null;
  preview_job: string | null;
  live_job: string | null;
  live_version: number | null;
  live_engine: string | null;
  live_json: string | null;
  published_at: number | null;
  removal_notice_at?: number | null;   // when the owner was told the card will be removed (migration 0013)
  created_at: number;
  updated_at: number;
}

export interface AssetRow {
  id: string;
  card_id: string;
  kind: string;
  path: string;
  r2_key: string;
  bytes: number;
  width: number | null;
  height: number | null;
  content_type: string;
  created_at: number;
}

export const MAX_DRAFT_BYTES = 100_000;
export const DRAFT_IDLE_DAYS = 90;

// ---------- removal after the event

const DAY = 86_400_000;
const MYT = 8 * 3_600_000;              // Malaysia keeps UTC+8 all year (no daylight saving)
export const REMOVE_AFTER_DAYS = 60;    // every card is removed this long after its event (lib/cleanup.ts)
export const NOTICE_DAYS = 7;           // the owner is emailed this long before
export const MIN_NOTICE_DAYS = 6;       // and a card is never removed sooner than this after that email (it went at 04:00 on the day, a week before)

/**
 * When a card is removed: the end of the 60th day after its event, Malaysian time (00:00 the day after), or null for a card with no date.
 * The event is the later of the start and the end. lib/cleanup.ts asks the same in SQL (REMOVE_AT_SQL): keep the two in step.
 */
export function removalAt(draft: Record<string, any>): number | null {
  const times = [draft.date?.start, draft.date?.end].map((v) => (typeof v === "string" ? Date.parse(v) : NaN)).filter(Number.isFinite);
  if (!times.length) return null;
  const day = new Date(Math.max(...times) + MYT);
  return Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + REMOVE_AFTER_DAYS + 1) - MYT;
}

/** The removal date the couple is shown: as above, unless the reminder went late (a date changed late, a send failed), which moves it on. */
export function removesAt(row: Pick<CardRow, "removal_notice_at">, draft: Record<string, any>): number | null {
  const at = removalAt(draft);
  if (at === null) return null;
  return row.removal_notice_at ? Math.max(at, row.removal_notice_at + MIN_NOTICE_DAYS * DAY) : at;
}
export { KIT_VERSION, mergePatch };

// A repeat order stays in progress until staff finish every paid order of this product (the PDF sent, the cards posted, the final video uploaded).
export const CARD_SELECT = `SELECT cards.*, CASE WHEN cards.product IN ('pdf','print','video') THEN
  (SELECT CASE WHEN COUNT(*) = 0 THEN NULL WHEN COUNT(delivered_at) < COUNT(*) THEN 'in_progress' ELSE 'completed' END
   FROM payments WHERE card_id = cards.id AND kind = cards.product AND status = 'paid')
  END AS order_status FROM cards`;

/** Owner or admin. Anyone else gets null, which routes answer as 404 so existence is not revealed. */
export async function ownedCard(db: D1Database, user: SessionUser, id: string): Promise<CardRow | null> {
  const row = await db.prepare(CARD_SELECT + " WHERE id = ?").bind(id).first<CardRow>();
  if (!row || row.status === "archived") return null;
  return row.owner_user_id === user.id || user.role === "admin" ? row : null;
}

export const assetsOf = (db: D1Database, cardId: string) =>
  db.prepare("SELECT * FROM card_assets WHERE card_id = ? ORDER BY created_at, path").bind(cardId).all<AssetRow>().then((r) => r.results);

export function parseDraft(row: Pick<CardRow, "draft_json">): Record<string, any> {
  try {
    const value = JSON.parse(row.draft_json);
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

/** The add-ons this card has bought (keys the kit knows; anything else in the column is ignored). */
export function addonsOf(card: Pick<CardRow, "addons">): string[] {
  try {
    const list = JSON.parse(card.addons || "[]");
    return Array.isArray(list) ? list.filter((k) => typeof k === "string" && (ADDON_KEYS as string[]).includes(k)) : [];
  } catch {
    return [];
  }
}

/** Guest settings from the version actually published. Cards with older builds still use their original data path. */
export function liveGuestSettings(card: Pick<CardRow, "live_json" | "draft_json">) {
  if (card.live_json) return parseDraft({ draft_json: card.live_json });
  const { gifts, rsvp, date } = parseDraft(card);
  return { gifts, rsvp, rsvpCutoff: eventDayStart(date?.start, date?.timeZone) };
}

/** The kit's verdict on this card: what is wrong, what is missing, whether it may go on. */
export function statusOf(card: CardRow, draft: Record<string, any>, assets: Pick<AssetRow, "path">[]): DraftStatus {
  const status = draftStatus(draft, { tier: card.tier, addons: addonsOf(card), lang: cardLang(card), slug: card.slug, assets: assets.map((a) => a.path) });
  const start = fromIso(draft.date?.start), end = fromIso(draft.date?.end);
  if (start && end && start.date !== end.date) {
    status.problems.push({ path: "date.start", field: "Tarikh majlis", message: "Gunakan tarikh yang sama untuk masa mula dan tamat." });
    status.ready = false;
  }
  if (isPrinted(card.product)) {
    const { missing, problems } = printStatus(status);
    const instructions = printProduct(card.product) ? printDetails(draft) : null;
    if (instructions) {
      const {title} = instructions;
      if (!title?.trim()) missing.push({path:"host.print.title", step:"pasangan", label:"Tajuk majlis", reason:"required"});

    }
    for (const m of missing) if (m.path === "theme") m.step = "pasangan";
    return { ...status, missing, problems, ready: false, completeness: { total: printFields.size, done: printFields.size - missing.filter(m=>printFields.has(m.path)).length } };
  }
  if (status.features.mempelai && !(supportsCeremony(draft.theme) && draft.host?.wording?.calendar)) {
    for (const who of ["groom", "bride"]) {
      const parents = draft.couple?.[who]?.parentsHtml;
      status.completeness.total++;
      if (typeof parents === "string" && htmlToLines(parents).filter((s) => s.replace(/^&/, "").trim()).length >= 2) {
        status.completeness.done++;
      } else {
        status.missing.push({ path: `couple.${who}.parentsHtml`, label: who === "groom" ? "Ibu bapa pengantin lelaki" : "Ibu bapa pengantin perempuan", step: "gaya", reason: "feature" });
        status.ready = false;
      }
    }
  }
  for (const m of status.missing) {
    if (m.path === "meta.ogImage" || m.path.startsWith("cover/")) { m.step = "terbit"; m.label = "Gambar paparan pautan"; }
    if (m.path.startsWith("portrait/")) m.step = "gaya";
  }
  return status;
}

const text = (v: unknown) => (typeof v === "string" ? v : "");

/** "Aisyah & Hafiz" in the order of the card, or "" while the names are not filled in. */
export function namesOf(draft: Record<string, any>): string {
  const g = text(draft.couple?.groom?.short) || text(draft.couple?.groom?.name);
  const b = text(draft.couple?.bride?.short) || text(draft.couple?.bride?.name);
  const [a, c] = draft.couple?.first === "bride" ? [b, g] : [g, b];
  return [a, c].filter(Boolean).join(" & ");
}

export function cardView(row: CardRow, draft: Record<string, any>, status: DraftStatus) {
  return {
    id: row.id,
    slug: row.slug,
    lang: cardLang(row),
    tier: row.tier,
    product: row.product ?? "digital",
    addons: addonsOf(row),
    status: row.status,
    orderStatus: row.order_status ?? null,
    theme: THEME_KEYS.includes(draft.theme) ? draft.theme : null,
    names: namesOf(draft),
    version: row.draft_version,
    kitVersion: row.kit_version,
    completeness: status.completeness,
    ready: status.ready,
    printReady: printStatus(status).ready,
    previewVersion: row.preview_version,
    publishedAt: row.published_at,
    removesAt: row.status === "archived" ? null : removesAt(row, draft),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export async function fullView(db: D1Database, row: CardRow) {
  const draft = parseDraft(row);
  const assets = await assetsOf(db, row.id);
  const status = statusOf(row, draft, assets);
  return {
    card: cardView(row, draft, status),
    draft,
    status,
    allowed: { features: effectiveFeatures(draft, row.tier, addonsOf(row)) },
    assets: assets.map(assetView)
  };
}

export const assetView = (a: AssetRow) => ({ id: a.id, kind: a.kind, path: a.path, bytes: a.bytes, width: a.width, height: a.height, contentType: a.content_type, createdAt: a.created_at });

// ---------- changing a draft

/** The top-level parts of a draft a customer may change. Everything else (hosting, store, package, meta, ...) belongs to the system. */
export const EDITABLE_KEYS = ["lang", "theme", "palette", "couple", "host", "date", "venue", "aturcara", "music", "gallery", "contacts", "rsvp", "features", "gifts", "duitnow", "dressCode", "ayat"] as const;

const isObject = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);

/**
 * Where an uploaded file may be referenced from. The patch route calls this so a customer cannot point the card at anything but a canonical
 * path of their own uploads (the publish job copies files by the asset table, never by a path found in the draft).
 */
export function fileRefProblems(draft: Record<string, any>): string[] {
  const bad: string[] = [];
  if (Array.isArray(draft.gallery)) {
    draft.gallery.forEach((g: any, i: number) => {
      if (!isObject(g) || typeof g.src !== "string" || !/^gallery\/\d{1,2}\.(webp|jpg|png)$/.test(g.src)) bad.push(`gallery.${i}.src`);
    });
  }
  if (draft.music?.src !== undefined && !/^audio\/song\.(mp3|m4a)$/.test(String(draft.music.src))) bad.push("music.src");
  if (draft.music?.type !== undefined && !["audio/mpeg", "audio/mp4"].includes(String(draft.music.type))) bad.push("music.type");
  if (draft.music?.fallback !== undefined) bad.push("music.fallback");
  if (draft.duitnow?.image !== undefined && !/^duitnow\/qr\.(png|webp)$/.test(String(draft.duitnow.image))) bad.push("duitnow.image");
  return bad;
}

/** Whether a link the customer typed is safe to save: empty, an address without a scheme yet (the kit adds https:// when the card is
 *  built), or http(s). Anything with another scheme (javascript:, data:, vbscript:, ...) would run or open something else when clicked, in
 *  the builder or on the card, so it is never stored. The browser ignores tabs, newlines and spaces inside a scheme ("java\tscript:"),
 *  so they are dropped before looking. The full check (Google Maps or Waze, https only) is the kit's checkUrl, at preview and publish:
 *  autosave stores what is typed, letter by letter, and "https://sho" must not be refused on the way. */
export function safeLink(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true;
  if (typeof value !== "string" || value.length > 500) return false;
  const text = value.replace(/[\u0000- \u007f]/g, "");
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(text)?.[1]?.toLowerCase();
  if (!scheme) return true;
  // "maps.app.goo.gl:443/..." would read as a scheme: a host with a dot is an address, not a scheme
  if (scheme.includes(".")) return true;
  return scheme === "https" || scheme === "http";
}

/** The draft's link fields (the venue's map links and every gift's shop link) that are not safe to store, as field paths. */
export function linkProblems(draft: Record<string, any>): string[] {
  const bad: string[] = [];
  for (const key of ["maps", "waze"]) if (isObject(draft.venue) && !safeLink(draft.venue[key])) bad.push(`venue.${key}`);
  const items = draft.gifts?.items;
  if (Array.isArray(items)) items.forEach((g: any, i: number) => { if (isObject(g) && !safeLink(g.url)) bad.push(`gifts.items.${i}.url`); });
  return bad;
}
