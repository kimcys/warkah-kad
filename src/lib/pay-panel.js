import { printBrief, printProduct } from "../../shared/print-details.js";
import { calendarLabel } from "./print-fields.js";
import { resolveWording } from "@warkah/card-kit";
// Paying online (CHIP: FPX online banking, cards, DuitNow QR and e-wallets) for the website card and for its print-ready PDF.
//   packagePanel  in the builder's last step: choose Asas or Premium (or move up to Premium) and pay, then publish
//   orderPanel    A6 PDF, printed cards and the motion video, with order tracking and WhatsApp proof status
//   paymentPage   /app/cards/:id/bayaran/:pid, where CHIP sends the customer back: asks the server how the payment stands
import { fromIso } from "@warkah/card-kit";
import { h, icon } from "./dom.js";
import { t } from "./i18n.js";
import { mailTo } from "./chrome.js";
import { MY_STATES, PRINT_CARDS, PRINT_DIMENSIONS, PRINT_PDF, PRINT_SIZE, VIDEO, deliveryNote, deliveryShort, printQuote } from "./print-prices.js";

export function printSummary(draft, { design, edit, product } = {}) {
  const paper = printProduct(product) ? printBrief(draft) : draft.host?.print;
  const w = paper ? null : draft.wording || resolveWording(draft);
  const { couple = {}, host, date, venue, contacts } = draft;
  const first = fromIso(date?.start), end = fromIso(date?.end);
  const order = couple.first === "bride" ? ["bride", "groom"] : ["groom", "bride"];
  const day = first && new Intl.DateTimeFormat(({ms:"ms-MY",en:"en-MY",zh:"zh-Hans",ta:"ta-MY"})[draft.lang || "ms"], {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kuala_Lumpur"
  }).format(new Date(date.start));
  const row = (label, value, note) => value ? h("div", { class: "brief-row" },
    h("dt", {}, t(label)), h("dd", {}, value, note ? h("span", {}, note) : null)) : null;
  const section = (title, step, rows) => h("section", { class: "brief-section" },
    h("div", { class: "brief-title" }, h("h4", {}, t(title)),
      edit ? h("button", { type: "button", class: "btn light slim", "aria-label": t("Edit {part}", { part: t(title) }),
        onclick: () => edit(step) }, icon("edit"), t("Edit")) : null),
    h("dl", {}, ...rows));
  return h("section", { class: "print-brief" },
    h("h3", {}, t("Butiran tempahan")),
    section("Rekaan & nama", "pasangan", [
      row("Rekaan", [design?.name || draft.theme, design?.code].filter(Boolean).join(" · ")),
      paper && row("Bahasa kad",({ms:"Bahasa Melayu",en:"English",zh:"简体中文",ta:"தமிழ்"})[draft.lang || "ms"]),
      paper && row("Tajuk majlis",paper.title),
      paper && row("Bismillah",paper.bismillah?t("Ya"):t("Tidak")),
      paper && row("Nama dalam tulisan lain",paper.alternate),
      ...order.map((who) => {
        const person = couple[who] || {};
        return row(w ? (who === "bride" ? "Pengantin 2" : "Pengantin 1") : who === "bride" ? "Pengantin perempuan" : "Pengantin lelaki",
          [person.name, person.full].filter(Boolean).join(" ") || person.short,
          person.short ? t("Nama pendek · {name}", { name: person.short }) : "");
      }),
      row(host?.inviting && host.inviting.mode!=="first" ? "Siapa yang menjemput?" : paper ? (order[0]==="bride"?"Ibu bapa pengantin perempuan":"Ibu bapa pengantin lelaki") : "Tuan rumah", paper?.hosts ?? (w ? w.hosts : host?.parents?.join(" & "))),
      row("Hashtag / Quotation", couple.hashtag)
    ]),
    paper && section("Teks jemputan", "pasangan", [
      row("Pembukaan",paper.bismillah ? "بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ" : paper.symbol),
      row("Salam",paper.greeting),row("Jemputan",paper.invitation),
      row("Majlis",paper.relation),row("Penghargaan",paper.thanks)
    ]),
    w && section("Teks jemputan", "pasangan", [
      row("Bahasa kad", ({ms:"Bahasa Melayu",en:"English",zh:"简体中文",ta:"தமிழ்"})[draft.lang || "ms"]),
      row("Majlis", w.title), row("Bismillah", w.bismillah ? t("Ya") : t("Tidak")),
      row("Salam", w.greeting), row("Jemputan", w.invitation), row("Nama", w.alternate),
      row("Tarikh kedua", w.secondary), row("Penghargaan", w.thanks)
    ]),
    section("Majlis", "majlis", [
      row("Tarikh & masa", day, [first?.time, end?.time].filter(Boolean).join(" – ")),
      paper && row("Kalendar pada kad",calendarLabel(paper.calendar),paper.secondary),
      row("Tempat", venue?.name, venue?.address),
      ...(contacts || []).map((r) => row("Untuk dihubungi", [r.name, r.role].filter(Boolean).join(" · ") || r.phone, r.name && r.phone))
    ]));
}

const RM = (n) => `RM${Number.isInteger(n) ? n : n.toFixed(2)}`;
// Under every pay button: how CHIP takes the money, and the refund policy before anyone pays (in a new tab, so the order being filled in stays).
const METHODS = () => h("div", { class: "pay-notes" },
  h("p", { class: "pay-methods" }, icon("lock"), t("Bayaran selamat melalui CHIP: FPX perbankan dalam talian, kad debit/kredit, DuitNow QR dan e-dompet.")),
  h("p", { class: "pay-methods" }, h("a", { href: "/terma/bayaran-balik", target: "_blank", rel: "noopener" }, t("Baca polisi bayaran balik sebelum membayar"))));

async function go_(api, cardId, body, onError) {
  try {
    const r = await api.checkout(cardId, body);
    location.assign(r.checkoutUrl);   // CHIP's payment page (or the pretend one in local testing)
    return true;
  } catch (e) {
    onError(e?.body?.error === "payment_unavailable" ? t("Pembayaran dalam talian tidak tersedia sekarang. Cuba sebentar lagi atau hubungi kami melalui e-mel.")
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
      kids.push(h("p", { class: "quiet" }, t("Bayaran CHIP tidak tersedia buat masa ini.")),
        h("button", { type: "button", class: "btn light slim", onclick: load }, t("Cuba lagi")));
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
            h("span", { class: "pay-tier-top" }, h("b", {}, t(x.label)), h("span", { class: "pay-price" }, RM((info.prices[x.id] ?? x.priceRM * 100) / 100))),
            x.note ? h("small", {}, t(x.note)) : null))),
        h("p", { class: "quiet" }, deliveryNote("digital")),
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

const quantityKey = (id) => `warkah:print:${id}`;
export function rememberQuantity(id, n) {
  try { localStorage.setItem(quantityKey(id), String(n)); } catch { /* storage may be disabled */ }
}
function orderQuantity(id) {
  try { return Number(localStorage.getItem(quantityKey(id))); } catch { return 0; }
}

// A step is one published pack. The list also allows jumping straight to any available quantity.
export function packPicker(initial, onChange) {
  const label = t("Bilangan kad fizikal");
  const select = h("select", { "aria-label": label }, ...PRINT_CARDS.map(([n, rm]) =>
    h("option", { value: n, selected: n === initial }, `${n} ${t("keping")} · ${RM(rm)}`)));
  const step = (delta) => {
    select.selectedIndex += delta;
    changed();
  };
  const prev = h("button", { type: "button", "aria-label": t("Kurangkan kuantiti"), onclick: () => step(-1) }, "−");
  const next = h("button", { type: "button", "aria-label": t("Tambah kuantiti"), onclick: () => step(1) }, "+");
  function sync() {
    prev.disabled = select.selectedIndex <= 0;
    next.disabled = select.selectedIndex >= PRINT_CARDS.length - 1;
  }
  function changed() {
    sync();
    onChange(Number(select.value));
  }
  select.addEventListener("change", changed);
  sync();
  const node = h("fieldset", { class: "pack-picker" }, h("legend", {}, label),
    h("div", { class: "pack-controls" }, prev, select, next));
  return { node, get value() { return Number(select.value); } };
}

/**
 * PDF and print orders share a WhatsApp proof. Print also needs a quantity and shipping address.
 * ready: the names and the event are complete (what is printed); until then the panel says so instead of selling.
 */
export function orderPanel({ api, card, ready, product = "pdf", compact = false }) {
  const box = h("section", { class: `pay-pdf${compact ? " compact" : ""}`, "aria-labelledby": `order-${card.id}-${product}` });
  const size = PRINT_SIZE;
  let info = null, busy = false, err = "";
  const delivery = { name: "", phone: "", address: "", postcode: "", city: "", state: "" };
  let filled = false, again = false;   // once an order is paid, ordering more waits behind "Tempah lagi"
  const isPrint = product === "print", isVideo = product === "video";
  const picker = isPrint ? packPicker(orderQuantity(card.id), (n) => {
    rememberQuantity(card.id, n);
    if (info?.online) paintTotal();
    else paint();
  }) : null;
  const pdfSen = () => isVideo ? (info?.prices?.video ?? VIDEO.priceRM * 100) : (info?.prices?.pdf ?? PRINT_PDF.priceRM * 100);
  const wasSen = () => isVideo ? (info?.prices?.videoWas ?? VIDEO.wasRM * 100) : null;
  const input = (key, label, attrs = {}) => {
    const el = h(attrs.kind === "select" ? "select" : attrs.kind === "textarea" ? "textarea" : "input", { ...(attrs.kind ? {} : { type: attrs.type || "text" }), value: delivery[key], autocomplete: attrs.autocomplete, inputmode: attrs.inputmode, maxlength: attrs.max, rows: attrs.rows },
      ...(attrs.kind === "select" ? [h("option", { value: "", disabled: true, selected: !delivery[key] }, t("Pilih negeri")), ...MY_STATES.map((st) => h("option", { value: st, selected: st === delivery[key] }, st))] : []));
    if (attrs.kind === "textarea") el.value = delivery[key];
    el.addEventListener(attrs.kind === "select" ? "change" : "input", () => { delivery[key] = el.value; if (key === "state") paintTotal(); });
    return h("label", { class: `pay-input ${attrs.wide ? "wide" : ""}` }, h("span", { class: "lab" }, label), el);
  };
  const total = h("div", { class: "pay-total", "aria-live": "polite", "aria-atomic": "true" });
  const payBtn = h("button", { type: "button", class: "btn primary pay-go", onclick: () => buy() });
  const paintTotal = () => {
    const quote = isPrint ? printQuote(picker.value, delivery.state) : null;
    const amount = isPrint ? quote?.totalSen : pdfSen();
    payBtn.disabled = busy || amount == null;
    payBtn.textContent = busy ? t("Membuka halaman bayaran…")
      : amount == null ? t("Pilih negeri penghantaran") : t("Bayar {rm} melalui CHIP", { rm: RM(amount / 100) });
    if (picker) picker.node.disabled = busy;
    const rows = [];
    const add = (label, value, cls = "") => rows.push(h("span", { class: cls }, label), h("span", { class: cls }, value));
    if (quote) {
      add(t("Kad A6 · {n} keping", { n: picker.value }), RM(quote.cardsSen / 100));
      add(t("E-kad PDF"), t("Percuma"));
      add(t("Penghantaran"), quote.shipping ? RM(quote.shipping.priceRM) : t("Pilih negeri"));
    }
    add(t("Jumlah"), amount == null ? "—" : RM(amount / 100), "sum");
    total.replaceChildren(...rows);
  };
  const orderRow = (p) => h("div", { class: "pay-order" },
    h("span", { class: "pay-order-what" }, h("b", {}, p.kind === "print" ? t("{n} keping {size}", { n: p.quantity, size: p.size }) : p.kind === "video" ? t("Video gerak") : t("PDF {size}", { size: p.size }), " · ", RM(p.amountRM)),
      p.kind === "video" ? (p.hasVideo ? null : h("small", {}, deliveryNote("video"))) : progressDetails(p),
      h("small", {}, t("Dibayar {date}", { date: new Date(p.paidAt).toLocaleDateString("ms-MY", { day: "numeric", month: "short", year: "numeric" }) })),
      h("small", {}, t("Pindaan {n}/3", { n: p.amendments || 0 })),
      p.kind === "print" && p.tracking ? h("small", {}, t("No. penjejakan: {n}", { n: p.tracking })) : null),
    p.kind === "pdf" && p.hasPdf ? h("a", { class: "btn primary slim", href: api.paymentPdfUrl(card.id, p.id) }, icon("download"), t("Muat turun PDF"))
      : p.kind === "video" && p.hasVideo ? h("a", { class: "btn primary slim", href: api.paymentVideoUrl(card.id, p.id) }, icon("download"), t("Muat turun video"))
      : p.kind === "video" ? h("span", { class: "badge" }, p.proofState === "approved" ? t("Video akhir sedang disediakan") : p.proofState === "sent" ? t("Semak WhatsApp") : t("Draf sedang disediakan"))
      : p.kind === "print" && p.delivered ? h("span", { class: "badge live" }, t("Sudah dipos"))
      : h("span", { class: "badge" }, p.delivered ? t("PDF disahkan") : p.proofState === "approved" ? t("Disahkan untuk cetakan")
        : p.proofState === "sent" ? t("Semak WhatsApp") : t("Draf sedang disediakan")));
  const paint = () => {
    const head = h("div", { class: "pay-pdf-head" },
      h("div", {}, h("h3", { id: `order-${card.id}-${product}` }, isPrint ? t("Kad fizikal A6") : isVideo ? t("Video gerak") : t("E-kad PDF A6")),
        h("p", { class: "quiet" }, isVideo ? t("Video {s} saat, MP4 menegak untuk WhatsApp dan media sosial", { s: VIDEO.seconds }) : [PRINT_DIMENSIONS, " · ", isPrint ? t("Termasuk e-kad PDF percuma") : t("Melalui WhatsApp")]),
        h("p", { class: "quiet" }, deliveryShort(product))),
      !isPrint ? h("span", { class: "pay-price big" }, wasSen() ? h("s", { class: "price-was", "aria-label": t("Harga asal {p}", { p: RM(wasSen() / 100) }) }, RM(wasSen() / 100)) : null, wasSen() ? " " : null, RM(pdfSen() / 100)) : null);
    const kids = [head];
    if (!info) kids.push(h("p", { class: "quiet" }, t("Memuatkan…")));
    else {
      for (const p of info.payments.filter((x) => x.kind === product && x.status === "paid")) kids.push(orderRow(p));
      const reorder = info.payments.some((x) => x.kind === product && x.status === "paid") && !again;
      if (isPrint && !reorder && info.online) kids.push(picker.node);
      if (!info.online) {
        if (isVideo) kids.push(h("a", {class:"btn light slim", href:mailTo(t("Salam, saya mahu tempah video gerak untuk kad saya: {slug}", {slug:card.slug}))}, icon("envelope"), t("Tempah melalui e-mel")));
        else if (!reorder) kids.push(h("p", {class:"quiet", role:"status"}, t("Bayaran CHIP tidak tersedia buat masa ini. Sila cuba sebentar lagi.")));
      } else if (reorder) {
        if (!isVideo) kids.push(h("button", { type: "button", class: "btn light slim", onclick: () => { again = true; paint(); } }, icon("plus"), t("Tempah lagi")));
      } else if (!ready) {
        kids.push(h("p", { class: "quiet" }, t("Lengkapkan nama dan butiran majlis dahulu, kemudian anda boleh membuat tempahan.")));
      } else {
        if (isPrint) {
          kids.push(h("fieldset", { class: "pay-address" }, h("legend", {}, t("Maklumat penghantaran")),
              input("name", t("Nama penerima"), { autocomplete: "name", max: 80 }),
              input("phone", t("Nombor WhatsApp"), { type: "tel", autocomplete: "tel", inputmode: "tel", max: 20 }),
              input("address", t("Alamat"), { kind: "textarea", rows: 2, autocomplete: "street-address", max: 200, wide: true }),
              input("postcode", t("Poskod"), { inputmode: "numeric", autocomplete: "postal-code", max: 5 }),
              input("city", t("Bandar"), { autocomplete: "address-level2", max: 60 }),
              input("state", t("Negeri"), { kind: "select", wide: true })));
        } else kids.push(h("div", { class: "pay-address" }, input("phone", isVideo ? t("Nombor WhatsApp untuk menerima draf video") : t("Nombor WhatsApp untuk menerima PDF"), { type: "tel", autocomplete: "tel", inputmode: "tel", max: 20, wide: true })));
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
    delivery.phone = delivery.phone.trim();
    if (!/^\+?[0-9][0-9 -]{7,18}$/.test(delivery.phone) || !/^\d{8,15}$/.test(delivery.phone.replace(/\D/g, ""))) {
      err = t("Semak nombor WhatsApp."); paint(); return;
    }
    if (isPrint) {
      const d = Object.fromEntries(Object.entries(delivery).map(([k, v]) => [k, String(v).trim()]));
      if (Object.values(d).some((v) => !v)) { err = t("Isi semua butiran penghantaran."); paint(); return; }
      if (!/^\d{5}$/.test(d.postcode)) { err = t("Poskod mesti 5 angka."); paint(); return; }
      Object.assign(delivery, d);
    }
    busy = true; paint();
    const body = isPrint ? { kind: "print", size, quantity: picker.value, delivery: { ...delivery } } : isVideo ? { kind: "video", whatsapp: delivery.phone } : { kind: "pdf", size, whatsapp: delivery.phone };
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

export function orderProgress(p) {
  return h("span", { class: p.delivered ? "badge live" : "badge" },
    p.delivered ? t("Tempahan selesai") : t("Sedang diproses"));
}

// while an order is open: who gets in touch next, and how long it takes (DELIVERY)
function progressDetails(p) {
  return h("div", {}, orderProgress(p),
    !p.delivered && p.proofState === "preparing" ? h("small", {}, t("Admin Warkah akan menghubungi anda melalui WhatsApp untuk semakan draf.")) : null,
    p.delivered ? null : h("small", {}, deliveryNote(p.kind)));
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
    const what = p.kind === "pdf" ? t("Kad PDF {size}", { size: p.size }) : p.kind === "video" ? t("Video gerak") : p.kind === "print" ? t("Kad fizikal {size} × {n}", { size: p.size, n: p.quantity }) : t("Pakej {tier}", { tier: p.tier === "full" ? "Premium" : "Asas" });
    if (p.status === "paid") {
      body.replaceChildren(h("div", { class: "pay-done ok" }, icon("check")),
        h("h2", {}, t("Terima kasih, bayaran diterima")),
        h("p", { class: "quiet" }, `${what} · ${RM(p.amountRM)}`),
        p.kind === "print" || p.kind === "pdf" ? progressDetails(p) : p.kind === "video" ? h("p", { class: "quiet" }, deliveryNote("video")) : null,
        p.kind !== "card"
          ? h("p", {}, t("Pesanan anda diterima. Ikuti status pesanan di halaman kad."))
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
        h("a", { class: "btn light", href: mailTo(t("Salam, saya ada masalah membuat bayaran untuk kad saya.")) }, icon("envelope"), t("Hubungi kami"))));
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
