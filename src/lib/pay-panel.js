// Paying online (CHIP: FPX online banking, cards, DuitNow QR and e-wallets) for the website card and for its print-ready PDF.
//   packagePanel  in the builder's last step: choose Asas or Premium (or move up to Premium) and pay, then publish
//   orderPanel    the PDF (A5/A6) and printed cards (A5/A6, a quantity, posted): order, pay, follow it, download the PDF when it is ready
//   paymentPage   /app/cards/:id/bayaran/:pid, where CHIP sends the customer back: asks the server how the payment stands
// When online payment is not set up (no CHIP keys), the panels fall back to WhatsApp, as before.
import { h, icon } from "./dom.js";
import { t } from "./i18n.js";
import { wa } from "./chrome.js";
import { BORNEO_STATES, MY_STATES, PRINT_CARDS, PRINT_DELIVERY, printPriceSen } from "./print-prices.js";

const RM = (n) => `RM${Number.isInteger(n) ? n : n.toFixed(2)}`;
const METHODS = () => h("p", { class: "pay-methods" }, icon("lock"), t("Bayaran selamat melalui CHIP: FPX perbankan dalam talian, kad debit/kredit, DuitNow QR dan e-dompet."));

async function go_(api, cardId, body, onError) {
  try {
    const r = await api.checkout(cardId, body);
    location.assign(r.checkoutUrl);   // CHIP's payment page (or the pretend one in local testing)
    return true;
  } catch (e) {
    onError(e?.body?.error === "payment_unavailable" ? t("Pembayaran dalam talian tidak tersedia sekarang. Cuba sebentar lagi atau hubungi kami di WhatsApp.")
      : e?.body?.error === "already_paid" ? t("Pakej ini sudah dibayar.")
      : e?.body?.error === "not_ready" ? t("Lengkapkan semua maklumat wajib kad anda dahulu.")
      : t("Tidak dapat memulakan pembayaran. Cuba lagi."));
    return false;
  }
}

/**
 * The package and its payment, for a card that cannot be published yet because it is not paid (or that may move up to Premium).
 * tiers: the catalogue's tiers ([{ id, label, priceRM, note }]).
 */
export function packagePanel({ api, card, tiers }) {
  const box = h("div", { class: "pay-panel", "aria-live": "polite" });
  let info = null, chosen = card.tier === "full" ? "full" : "basic", busy = false, err = "";
  const paint = () => {
    if (!info) { box.replaceChildren(h("p", { class: "quiet" }, t("Memuatkan pakej…"))); return; }
    const paid = info.card.status === "paid" || info.card.status === "live";
    const kids = [];
    if (!info.online) {
      kids.push(h("p", { class: "quiet" }, t("Hubungi kami untuk mengaktifkan pakej anda, kemudian anda boleh menerbitkan.")),
        h("a", { class: "btn light slim", href: wa(t("Salam, saya ingin mengaktifkan kad Warkah Kad saya: {slug}", { slug: card.slug })), target: "_blank", rel: "noopener noreferrer" }, icon("whatsapp"), t("Aktifkan melalui WhatsApp")));
      box.replaceChildren(...kids); return;
    }
    if (paid) {
      if (info.card.tier !== "basic" || !info.prices.upgrade) { box.replaceChildren(); return; }
      const amount = info.prices.upgrade / 100;
      kids.push(h("div", { class: "pay-up" },
        h("div", {}, h("strong", {}, t("Naik taraf ke Premium")), h("p", { class: "quiet" }, t("Buka ayat Al-Quran, wajah pengantin, galeri penuh dan semua ciri lain. Bayar beza harga sahaja."))),
        h("button", { type: "button", class: "btn light slim", disabled: busy, onclick: () => pay({ kind: "card", tier: "full" }) }, t("Bayar {rm}", { rm: RM(amount) }))));
    } else {
      kids.push(h("h4", { class: "pay-title" }, t("Pilih pakej dan bayar")),
        h("div", { class: "pay-tiers", role: "radiogroup", "aria-label": t("Pakej") }, ...tiers.filter((x) => x.id === "basic" || x.id === "full").map((x) =>
          h("button", { type: "button", role: "radio", class: "pay-tier", "aria-checked": String(chosen === x.id), onclick: () => { chosen = x.id; paint(); } },
            h("span", { class: "pay-tier-top" }, h("b", {}, x.label), h("span", { class: "pay-price" }, RM((info.prices[x.id] ?? x.priceRM * 100) / 100))),
            x.note ? h("small", {}, x.note) : null))),
        h("button", { type: "button", class: "btn primary pay-go", disabled: busy, onclick: () => pay({ kind: "card", tier: chosen }) },
          busy ? t("Membuka halaman bayaran…") : t("Bayar {rm} dan aktifkan", { rm: RM((info.prices[chosen] ?? 0) / 100) })),
        METHODS());
      if (info.test) kids.push(h("p", { class: "pay-test" }, t("Mod ujian: tiada wang sebenar dicaj.")));
    }
    if (err) kids.push(h("p", { class: "err", role: "alert" }, err));
    box.replaceChildren(...kids);
  };
  const pay = async (body) => { busy = true; err = ""; paint(); if (!(await go_(api, card.id, body, (m) => { err = m; }))) { busy = false; paint(); } };
  const load = async () => { try { info = await api.cardPayments(card.id); } catch { info = { online: false, card }; } paint(); };
  paint(); void load();
  return { node: box, reload: load };
}

/**
 * The printed products of a card, bought online: the PDF (A5/A6, download it once staff have finished it) and printed cards
 * (A5/A6, a quantity from the price list, posted to an address in Malaysia). product: "pdf" | "print".
 * ready: the names and the event are complete (what is printed); until then the panel says so instead of selling.
 */
export function orderPanel({ api, card, ready, product = "pdf", compact = false }) {
  const box = h("section", { class: `pay-pdf${compact ? " compact" : ""}`, "aria-labelledby": `order-${card.id}-${product}` });
  let info = null, size = "A6", quantity = PRINT_CARDS[0][0], busy = false, err = "";
  const delivery = { name: "", phone: "", address: "", postcode: "", city: "", state: "" };
  let filled = false, again = false;   // once an order is paid, ordering more waits behind "Tempah lagi"
  const isPrint = product === "print";
  const price = () => isPrint ? (printPriceSen(size, quantity, delivery.state || "Selangor") ?? 0) / 100 : (info?.prices?.pdf ?? 1500) / 100;
  const fromPrice = () => isPrint ? t("dari RM{n}", { n: PRINT_CARDS[0][1] }) : RM((info?.prices?.pdf ?? 1500) / 100);
  const input = (key, label, attrs = {}) => {
    const el = h(attrs.kind === "select" ? "select" : attrs.kind === "textarea" ? "textarea" : "input", { ...(attrs.kind ? {} : { type: attrs.type || "text" }), value: delivery[key], autocomplete: attrs.autocomplete, inputmode: attrs.inputmode, maxlength: attrs.max, rows: attrs.rows },
      ...(attrs.kind === "select" ? [h("option", { value: "", disabled: true, selected: !delivery[key] }, t("Pilih negeri")), ...MY_STATES.map((st) => h("option", { value: st, selected: st === delivery[key] }, st))] : []));
    if (attrs.kind === "textarea") el.value = delivery[key];
    el.addEventListener(attrs.kind === "select" ? "change" : "input", () => { delivery[key] = el.value; if (key === "state") paintTotal(); });
    return h("label", { class: `field ${attrs.wide ? "wide" : ""}` }, h("span", { class: "lab" }, label), el);
  };
  const total = h("div", { class: "pay-total" });
  const payBtn = h("button", { type: "button", class: "btn primary pay-go", onclick: () => buy() });
  const paintTotal = () => {
    payBtn.disabled = busy;
    payBtn.textContent = busy ? t("Membuka halaman bayaran…") : t("Bayar {rm}", { rm: RM(price()) });
    if (!isPrint) { total.replaceChildren(h("span", {}, t("Jumlah")), h("strong", {}, RM(price()))); return; }
    const row = PRINT_CARDS.find(([n]) => n === quantity);
    const cards = row ? (size === "A6" ? row[1] : row[2]) : 0;
    const post = BORNEO_STATES.includes(delivery.state) ? PRINT_DELIVERY.borneo : PRINT_DELIVERY.semenanjung;
    total.replaceChildren(
      h("span", {}, t("{n} keping {size}", { n: quantity, size })), h("span", {}, RM(cards)),
      h("span", {}, t("Penghantaran ({where})", { where: t(post.label) })), h("span", {}, RM(post.priceRM)),
      h("span", { class: "sum" }, t("Jumlah")), h("strong", { class: "sum" }, RM(cards + post.priceRM)));
  };
  const orderRow = (p) => h("div", { class: "pay-order" },
    h("span", { class: "pay-order-what" }, h("b", {}, p.kind === "print" ? t("{n} keping {size}", { n: p.quantity, size: p.size }) : t("PDF {size}", { size: p.size })),
      h("small", {}, t("Dibayar {date}", { date: new Date(p.paidAt).toLocaleDateString("ms-MY", { day: "numeric", month: "short", year: "numeric" }) })),
      p.kind === "print" && p.tracking ? h("small", {}, t("No. penjejakan: {n}", { n: p.tracking })) : null),
    p.kind === "pdf" && p.delivered ? h("a", { class: "btn primary slim", href: api.paymentPdfUrl(card.id, p.id) }, icon("download"), t("Muat turun PDF"))
      : p.kind === "print" && p.delivered ? h("span", { class: "badge live" }, t("Sudah dipos"))
      : h("span", { class: "badge" }, p.kind === "print" ? t("Sedang dicetak") : t("Sedang disediakan")));
  const paint = () => {
    const head = h("div", { class: "pay-pdf-head" },
      h("div", {}, h("h3", { id: `order-${card.id}-${product}` }, isPrint ? t("Kad fizikal") : t("Kad PDF untuk dicetak")),
        h("p", { class: "quiet" }, isPrint ? t("Dicetak depan dan belakang dengan nama dan butiran anda, kemudian dipos ke alamat anda.") : t("Muka depan dan belakang dengan nama dan butiran anda, sedia untuk kedai cetak."))),
      h("span", { class: "pay-price big" }, fromPrice()));
    const kids = [head];
    if (!info) kids.push(h("p", { class: "quiet" }, t("Memuatkan…")));
    else {
      for (const p of info.payments.filter((x) => x.kind === product && x.status === "paid")) kids.push(orderRow(p));
      if (!info.online) {
        kids.push(h("a", { class: "btn light slim", href: wa(isPrint ? t("Salam, saya mahu tempah kad fizikal untuk kad saya: {slug}", { slug: card.slug }) : t("Salam, saya mahu tempah PDF (A5/A6) untuk kad saya: {slug}", { slug: card.slug })), target: "_blank", rel: "noopener noreferrer" }, icon("whatsapp"), t("Tempah melalui WhatsApp")));
      } else if (info.payments.some((x) => x.kind === product && x.status === "paid") && !again) {
        kids.push(h("button", { type: "button", class: "btn light slim", onclick: () => { again = true; paint(); } }, icon("plus"), isPrint ? t("Tempah lagi") : t("Beli saiz lain")));
      } else if (!ready) {
        kids.push(h("p", { class: "quiet" }, t("Lengkapkan nama dan butiran majlis dahulu, kemudian anda boleh membuat tempahan.")));
      } else {
        const sizes = h("div", { class: "seg", role: "radiogroup", "aria-label": t("Saiz kertas") }, ...["A6", "A5"].map((s) =>
          h("button", { type: "button", role: "radio", "aria-checked": String(size === s), onclick: () => { size = s; paint(); } }, s === "A5" ? t("A5 (148 × 210 mm)") : t("A6 (105 × 148 mm)"))));
        kids.push(h("div", { class: "pay-field" }, h("span", { class: "lab" }, t("Saiz")), sizes));
        if (isPrint) {
          const qty = h("select", { class: "pay-select", "aria-label": t("Bilangan") }, ...PRINT_CARDS.map(([n, a6, a5]) => h("option", { value: n, selected: n === quantity }, `${n} ${t("keping")} · RM${size === "A6" ? a6 : a5}`)));
          qty.addEventListener("change", () => { quantity = Number(qty.value); paintTotal(); });
          kids.push(h("label", { class: "pay-field" }, h("span", { class: "lab" }, t("Bilangan")), qty),
            h("fieldset", { class: "pay-address" }, h("legend", {}, t("Hantar kepada")),
              input("name", t("Nama penerima"), { autocomplete: "name", max: 80 }),
              input("phone", t("Telefon"), { type: "tel", autocomplete: "tel", inputmode: "tel", max: 20 }),
              input("address", t("Alamat"), { kind: "textarea", rows: 2, autocomplete: "street-address", max: 200, wide: true }),
              input("postcode", t("Poskod"), { inputmode: "numeric", autocomplete: "postal-code", max: 5 }),
              input("city", t("Bandar"), { autocomplete: "address-level2", max: 60 }),
              input("state", t("Negeri"), { kind: "select", wide: true })));
        }
        paintTotal();
        kids.push(total, payBtn, METHODS());
        if (info.test) kids.push(h("p", { class: "pay-test" }, t("Mod ujian: tiada wang sebenar dicaj.")));
      }
    }
    if (err) kids.push(h("p", { class: "err", role: "alert" }, err));
    box.replaceChildren(...kids);
  };
  const buy = async () => {
    err = "";
    if (isPrint) {
      const d = Object.fromEntries(Object.entries(delivery).map(([k, v]) => [k, String(v).trim()]));
      if (Object.values(d).some((v) => !v)) { err = t("Isi semua butiran penghantaran."); paint(); return; }
      if (!/^\d{5}$/.test(d.postcode)) { err = t("Poskod mesti 5 angka."); paint(); return; }
      if (!/^\+?[0-9][0-9 -]{7,18}$/.test(d.phone)) { err = t("Semak nombor telefon."); paint(); return; }
      Object.assign(delivery, d);
    }
    busy = true; paint();
    const body = isPrint ? { kind: "print", size, quantity, delivery: { ...delivery } } : { kind: "pdf", size };
    if (!(await go_(api, card.id, body, (m) => { err = m; }))) { busy = false; paint(); }
  };
  paint();
  api.cardPayments(card.id).then((r) => {
    info = r;
    // the last address used for this card, to save typing it again
    const lastPrint = r.payments.find((p) => p.kind === "print" && p.delivery);
    if (lastPrint && !filled) { Object.assign(delivery, lastPrint.delivery); filled = true; }
    paint();
  }).catch(() => { info = { online: false, payments: [], prices: {} }; paint(); });
  return box;
}

/** The PDF, on a website card's page (an extra). */
export const pdfPanel = ({ api, card, ready }) => orderPanel({ api, card, ready, product: "pdf" });

/** Where CHIP sends the customer back: the payment's outcome, asked of the server (which asks CHIP), until it is final. */
export function paymentPage(ctx, cardId, pid) {
  const { api } = ctx;
  const body = h("div", { class: "pay-result", "aria-live": "polite" });
  let tries = 0, timer = 0;
  const back = (path, label, primary = false) => h("button", { type: "button", class: `btn ${primary ? "primary" : "light"}`, onclick: () => ctx.go(path) }, label);
  const show = (r) => {
    const p = r?.payment;
    if (!p) { body.replaceChildren(h("p", { class: "err" }, t("Bayaran ini tidak ditemui."))); return; }
    const what = p.kind === "pdf" ? t("Kad PDF {size}", { size: p.size }) : p.kind === "print" ? t("Kad fizikal {size} × {n}", { size: p.size, n: p.quantity }) : t("Pakej {tier}", { tier: p.tier === "full" ? "Premium" : "Asas" });
    if (p.status === "paid") {
      body.replaceChildren(h("div", { class: "pay-done ok" }, icon("check")),
        h("h2", {}, t("Terima kasih, bayaran diterima")),
        h("p", { class: "quiet" }, `${what} · ${RM(p.amountRM)}`),
        p.kind === "pdf"
          ? h("p", {}, t("Kami sedang menyediakan PDF anda. Ia akan muncul di halaman kad anda untuk dimuat turun sebaik sahaja siap."))
          : p.kind === "print"
            ? h("p", {}, t("Kami akan mencetak dan mengeposkan kad anda. Nombor penjejakan dipaparkan di halaman kad anda sebaik sahaja ia dipos."))
            : h("p", {}, t("Pakej anda sudah aktif. Lihat pratonton terakhir dan terbitkan kad anda.")),
        h("div", { class: "actions" },
          p.kind !== "card" ? back(`/app/cards/${cardId}`, t("Ke halaman kad"), true) : back(`/app/cards/${cardId}/terbit`, t("Terbitkan kad"), true),
          back("/app/cards", t("Kad saya"))));
      return;
    }
    if (p.status === "pending") {
      const waitLong = tries > 20;
      body.replaceChildren(h("div", { class: "pay-done wait" }, h("span", { class: "spinner", "aria-hidden": "true" })),
        h("h2", {}, waitLong ? t("Bayaran belum disahkan") : t("Mengesahkan bayaran…")),
        h("p", { class: "quiet" }, waitLong ? t("Jika anda sudah membayar, pengesahan mungkin mengambil masa beberapa minit. Halaman ini akan dikemas kini sendiri.") : `${what} · ${RM(p.amountRM)}`),
        h("div", { class: "actions" },
          p.checkoutUrl ? h("a", { class: "btn light", href: p.checkoutUrl }, t("Kembali ke halaman bayaran")) : null,
          back(`/app/cards/${cardId}`, t("Ke halaman kad"))));
      timer = setTimeout(load, tries < 10 ? 2000 : 6000);
      return;
    }
    body.replaceChildren(h("div", { class: "pay-done bad" }, icon("close")),
      h("h2", {}, p.status === "cancelled" ? t("Bayaran dibatalkan") : t("Bayaran tidak berjaya")),
      h("p", { class: "quiet" }, t("Tiada caj dibuat. Anda boleh cuba sekali lagi bila-bila masa.")),
      h("div", { class: "actions" },
        back(p.kind === "card" ? `/app/cards/${cardId}/terbit` : `/app/cards/${cardId}/bayar`, t("Cuba lagi"), true),
        h("a", { class: "btn light", href: wa(t("Salam, saya ada masalah membuat bayaran untuk kad saya.")), target: "_blank", rel: "noopener noreferrer" }, icon("whatsapp"), t("Hubungi kami"))));
  };
  async function load() {
    if (!body.isConnected && tries > 0) return;   // left the page
    tries++;
    try { show(await api.getPayment(cardId, pid)); }
    catch (e) { if (e?.status === 401) return ctx.signIn(); show(null); }
  }
  ctx.show(ctx.page(ctx.header(t("Bayaran"), Object.assign(() => ctx.go(`/app/cards/${cardId}`), { label: t("Ke halaman kad") })), body));
  body.replaceChildren(h("p", { class: "quiet" }, t("Mengesahkan bayaran…")));
  void load();
  return () => clearTimeout(timer);
}
