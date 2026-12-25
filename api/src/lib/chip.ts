// CHIP Collect (https://docs.chip-in.asia): the payment gateway. Test or live is chosen by the key (CHIP_SECRET_KEY); the API is the same.
//   POST /purchases/      -> { id, checkout_url, status: "created" }   prices in sen (RM 1.00 = 100)
//   GET  /purchases/{id}/ -> { id, status, purchase: { total, currency }, is_test }   "paid" = paid
// The Worker never trusts a redirect or a callback body: it reads the purchase back from this API before anything is marked paid.
// PAYMENT_MODE=fake (local development only) replaces CHIP with a pretend payment page served by this Worker.

import { localSite } from "./local";

export const CHIP_API = "https://gate.chip-in.asia/api/v1";

export type ChipStatus = "paid" | "pending" | "failed" | "cancelled";

export interface PurchaseRequest {
  email: string;
  product: string;
  amountSen: number;
  reference: string;
  successRedirect: string;
  failureRedirect: string;
  cancelRedirect: string;
  callback?: string;          // left out when the site is not reachable from CHIP (http://localhost)
}

export interface Purchase { id: string; checkoutUrl: string }
export interface PurchaseState { status: ChipStatus; amountSen: number | null; currency: string | null; isTest: boolean }

export class PaymentUnavailable extends Error {}

/** Whether online payment is set up: CHIP keys, or the local pretend mode. PAYMENT_MODE=fake on a site that is not local (lib/local.ts) is
 *  no mode at all: online payment is off, even with CHIP keys, and the pay panel offers ordering by e-mail. No pretend page, nothing paid. */
export function paymentMode(env: Cloudflare.Env): "chip" | "fake" | null {
  if (env.PAYMENT_MODE === "fake") return localSite(env) ? "fake" : null;
  return env.CHIP_SECRET_KEY && env.CHIP_BRAND_ID ? "chip" : null;
}

const api = (env: Cloudflare.Env) => (env.CHIP_API || CHIP_API).replace(/\/+$/, "");
const headers = (env: Cloudflare.Env) => ({ Authorization: `Bearer ${env.CHIP_SECRET_KEY}`, "Content-Type": "application/json", Accept: "application/json" });

export async function createPurchase(env: Cloudflare.Env, r: PurchaseRequest): Promise<Purchase> {
  const res = await fetch(`${api(env)}/purchases/`, {
    method: "POST",
    headers: headers(env),
    body: JSON.stringify({
      brand_id: env.CHIP_BRAND_ID,
      client: { email: r.email },
      purchase: { currency: "MYR", language: "ms", products: [{ name: r.product, price: r.amountSen, quantity: "1" }] },
      reference: r.reference,
      send_receipt: true,
      success_redirect: r.successRedirect,
      failure_redirect: r.failureRedirect,
      cancel_redirect: r.cancelRedirect,
      ...(r.callback ? { success_callback: r.callback } : {}),
      creator_agent: "Warkah Kad"
    })
  });
  const body: any = await res.json().catch(() => null);
  if (!res.ok || !body?.id || !body?.checkout_url) {
    console.error("chip create purchase failed", res.status, JSON.stringify(body)?.slice(0, 500));
    throw new PaymentUnavailable(`chip ${res.status}`);
  }
  if (body.is_test !== (env.PAYMENT_MODE === "test")) throw new PaymentUnavailable("CHIP purchase mode mismatch");
  return { id: String(body.id), checkoutUrl: String(body.checkout_url) };
}

/** CHIP's statuses, as this site understands them. Anything not final stays pending (the customer may still pay). */
export function statusOfChip(s: string): ChipStatus {
  if (s === "paid" || s === "cleared" || s === "settled") return "paid";
  if (s === "cancelled" || s === "expired") return "cancelled";
  if (s === "error" || s === "blocked") return "failed";
  return "pending";
}

export async function readPurchase(env: Cloudflare.Env, id: string): Promise<PurchaseState | null> {
  const res = await fetch(`${api(env)}/purchases/${encodeURIComponent(id)}/`, { headers: headers(env) });
  if (res.status === 404) return null;
  const body: any = await res.json().catch(() => null);
  if (!res.ok || !body) { console.error("chip read purchase failed", res.status); throw new PaymentUnavailable(`chip ${res.status}`); }
  const total = Number(body.purchase?.total ?? body.purchase?.total_override ?? NaN);
  if (typeof body.is_test !== "boolean") return null;
  return { status: statusOfChip(String(body.status)), amountSen: Number.isFinite(total) ? total : null, currency: body.purchase?.currency ?? null, isTest: body.is_test === true };
}
