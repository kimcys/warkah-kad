// What a customer pays for, and what a payment does once CHIP confirms it.
//   kind "card": the website card's package. A draft pays the package's price; a card already paid as Asas pays the difference to Premium.
//   PDF and physical orders use the same A6 artwork. Physical orders include the PDF.
import { TIERS } from "@warkah/card-kit";
import { paymentMode, readPurchase, type ChipStatus } from "./chip";
import type { CardRow } from "./cards";

import { PRINT_PDF, VIDEO } from "../../../shared/print-prices.js";
export { printPriceSen, PRINT_SIZE, MY_STATES } from "../../../shared/print-prices.js";
export const PDF_PRICE_SEN = PRINT_PDF.priceRM * 100;
export const VIDEO_PRICE_SEN = VIDEO.priceRM * 100;
export const VIDEO_WAS_SEN = VIDEO.wasRM * 100;
/** Orders staff prepare from the card's details, with a draft sent through WhatsApp and up to 3 rounds of amendments. */
export const PROOF_KINDS = ["pdf", "print", "video"] as const;
export type PaidTier = "basic" | "full";

export interface PaymentRow {
  // Pre-existing orders retain their original size. New checkouts accept A6 only.
  id: string; card_id: string; user_id: string; kind: "card" | "pdf" | "print" | "video"; tier: PaidTier | null; size: "A5" | "A6" | null;
  proof_json: string | null; proof_state: "preparing" | "sent" | "approved"; amendments: number; test_mode: number;
  proof_sent_at?: number | null; proof_wait_days?: number;
  quantity: number | null; delivery_json: string | null; tracking: string | null;
  amount_sen: number; currency: string; status: "pending" | ChipStatus; provider: "chip" | "fake"; provider_id: string | null;
  checkout_url: string | null; fake_result: string | null; created_at: number; paid_at: number | null; file_key: string | null; delivered_at: number | null;
}

export const tierPriceSen = (tier: string) => Math.round((TIERS.find((p) => p.id === tier)?.priceRM ?? 0) * 100);
export const tierLabel = (tier: string | null) => TIERS.find((p) => p.id === tier)?.label ?? String(tier ?? "");

/**
 * The price of a package for this card: the whole price on a draft, the difference when moving up from a paid Asas.
 * null when there is nothing to buy (already this package or better, or a custom card).
 */
export function cardPrice(row: CardRow, tier: PaidTier): number | null {
  const paid = row.status === "paid" || row.status === "live";
  if (row.tier === "custom") return null;
  if (!paid) return tierPriceSen(tier);
  if (row.tier === "basic" && tier === "full") return tierPriceSen("full") - tierPriceSen("basic");
  return null;
}

export const productName = (p: Pick<PaymentRow, "kind" | "tier" | "size" | "quantity">, slug: string) =>
  p.kind === "pdf" ? `Kad PDF ${p.size} (${slug})`
  : p.kind === "video" ? `Video gerak (${slug})`
  : p.kind === "print" ? `Kad fizikal ${p.size} x ${p.quantity}, termasuk penghantaran (${slug})`
  : `Kad digital Warkah Kad, pakej ${tierLabel(p.tier)} (${slug})`;

const deliveryOf = (p: PaymentRow) => { try { return p.delivery_json ? JSON.parse(p.delivery_json) : null; } catch { return null; } };

/** What the customer's pages are told about a payment. */
export function paymentView(p: PaymentRow) {
  return {
    id: p.id, kind: p.kind, tier: p.tier, size: p.size, quantity: p.quantity, amountRM: p.amount_sen / 100, status: p.status,
    createdAt: p.created_at, paidAt: p.paid_at,
    test: !!p.test_mode, hasPdf: p.kind !== "video" && !!p.file_key, hasVideo: p.kind === "video" && !!p.file_key, proofState: p.proof_state, amendments: p.amendments,
    delivered: !!p.delivered_at, deliveredAt: p.delivered_at,
    delivery: p.kind === "print" ? deliveryOf(p) : null, tracking: p.tracking,
    checkoutUrl: p.status === "pending" ? p.checkout_url : null
  };
}

/** Marks a payment paid once and does what it was for. Safe to call twice (a callback and a return page may both arrive). */
export async function markPaid(db: D1Database, p: PaymentRow, now: number): Promise<boolean> {
  const r = await db.prepare("UPDATE payments SET status = 'paid', paid_at = ?1 WHERE id = ?2 AND status != 'paid'").bind(now, p.id).run();
  if (!r.meta.changes) return false;
  if (p.kind === "card" && p.tier) {
    // the package is the card's from now on; a draft becomes paid (it may be published), a live card stays live
    await db.prepare("UPDATE cards SET tier = ?1, status = CASE WHEN status = 'draft' THEN 'paid' ELSE status END, updated_at = ?2 WHERE id = ?3 AND status != 'archived'")
      .bind(p.tier, now, p.card_id).run();
  }
  return true;
}

/**
 * Asks the gateway how a pending payment stands and records the answer. Returns the payment as it is now.
 * A payment only becomes paid when the gateway's own record says paid, for the right amount, in ringgit.
 */
export async function settle(env: Cloudflare.Env, p: PaymentRow, now: number): Promise<PaymentRow> {
  if (p.status !== "pending") return p;
  let status: ChipStatus = "pending";
  if (p.provider === "fake") {
    if (paymentMode(env) !== "fake") return p;
    status = p.fake_result === "paid" ? "paid" : p.fake_result === "cancel" ? "cancelled" : p.fake_result === "fail" ? "failed" : "pending";
  } else {
    if (!p.provider_id || paymentMode(env) !== "chip" || !!p.test_mode !== (env.PAYMENT_MODE === "test")) return p;
    const state = await readPurchase(env, p.provider_id);
    if (!state || state.isTest !== !!p.test_mode) status = "failed";
    else if (state.status === "paid" && (state.amountSen !== p.amount_sen || (state.currency && state.currency !== "MYR"))) {
      console.error("payment amount mismatch", p.id, state.amountSen, p.amount_sen, state.currency);
      status = "failed";
    } else status = state.status;
  }
  const db = env.DB;
  if (status === "paid") await markPaid(db, p, now);
  else if (status !== "pending") await db.prepare("UPDATE payments SET status = ?1 WHERE id = ?2 AND status = 'pending'").bind(status, p.id).run();
  return (await db.prepare("SELECT * FROM payments WHERE id = ?").bind(p.id).first<PaymentRow>()) ?? p;
}
