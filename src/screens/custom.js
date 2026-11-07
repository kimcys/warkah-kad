import { h, icon, toast } from "../lib/dom.js";
import { isSignedOut } from "../lib/session.js";
import { t } from "../lib/i18n.js";

// /app/requests: ask the Warkah team to design a theme (Reka Khas), and see where your requests are. The team replies on WhatsApp.
const STATUS = { new: "Baharu, belum dibalas", talking: "Sedang berbincang", accepted: "Diterima", declined: "Tidak dapat diteruskan", done: "Siap" };

function message(e) {
  const known = { too_many_open: t("Anda sudah ada tiga permintaan yang sedang menunggu. Tunggu kami membalas dahulu."), rate_limited: t("Terlalu banyak permintaan hari ini. Cuba esok."), invalid_input: t("Semak semula maklumat anda."), not_found: t("Kad itu tidak ditemui.") };
  return known[e?.code] || (e?.status >= 500 ? t("Ralat pada pelayan. Cuba lagi sebentar.") : t("Tidak dapat menghantar. Semak sambungan anda."));
}

export async function requestsView(ctx, cardId = "") {
  const { api, go, show, page, header, waiting, signIn, wide } = ctx;
  const back = () => go(cardId ? `/app/cards/${cardId}/terbit` : "/app/cards");
  show(waiting(t("Reka Khas")));
  let requests;
  try { requests = await api.listRequests(); } catch (e) {
    if (isSignedOut(e)) return signIn();
    show(page(header(t("Reka Khas"), back), h("p", { class: "err center pad2" }, t("Tidak dapat memuatkan permintaan anda.")), h("div", { class: "page-pad" }, h("button", { class: "btn light", onclick: () => requestsView(ctx, cardId) }, t("Cuba lagi")))));
    return;
  }

  const field = (label, control, hint) => h("label", { class: "field" }, h("span", { class: "lab" }, label), control, hint ? h("span", { class: "muted cd-hint" }, hint) : null);
  const name = h("input", { type: "text", maxlength: 80, autocomplete: "name" });
  const phone = h("input", { type: "tel", inputmode: "tel", maxlength: 16, autocomplete: "tel", placeholder: "012-345 6789" });
  const date = h("input", { type: "date" });
  const brief = h("textarea", { rows: 6, maxlength: 1500, placeholder: t("Contoh: tema pantai senja, warna emas dan biru laut, sedikit kaligrafi.") });
  const links = h("textarea", { rows: 3, maxlength: 500, placeholder: t("Pautan gambar atau kad yang anda suka (pilihan)") });
  const err = h("p", { class: "err", role: "alert" });
  const send = h("button", { type: "button", class: "btn primary" }, icon("send"), t("Hantar permintaan"));
  const open = requests.filter((r) => r.status === "new" || r.status === "talking").length;

  send.addEventListener("click", async () => {
    err.textContent = "";
    if (!name.value.trim() || !/^\+?[\d\s-]{8,16}$/.test(phone.value.trim()) || brief.value.trim().length < 10) { err.textContent = t("Isi nama, nombor telefon yang sah, dan huraikan reka bentuk anda (sekurang-kurangnya 10 huruf)."); return; }
    send.disabled = true;
    try {
      await api.createRequest({ name: name.value.trim(), phone: phone.value.trim(), brief: brief.value.trim(), ...(links.value.trim() ? { links: links.value.trim() } : {}), ...(date.value ? { weddingDate: date.value } : {}), ...(cardId ? { cardId } : {}) });
      toast(t("Permintaan dihantar"));
      await requestsView(ctx, cardId);
    } catch (e) { if (isSignedOut(e)) return signIn(); err.textContent = message(e); send.disabled = false; }
  });

  const list = requests.length ? h("section", { class: "cd-req-list" }, h("h2", { class: "sec" }, t("Permintaan anda")),
    ...requests.map((r) => h("article", { class: "cd-req" }, h("div", { class: "cd-top" }, h("strong", {}, r.name), h("span", { class: `cd-badge ${r.status}` }, t(STATUS[r.status] || r.status))), h("p", { class: "muted cd-small" }, r.brief.length > 160 ? `${r.brief.slice(0, 160)}…` : r.brief)))) : null;

  show(wide(page(header(t("Reka Khas"), back),
    h("div", { class: "page-pad cd-req-page" },
      h("p", {}, t("Mahu tema kad yang direka khas untuk anda? Ceritakan apa yang anda bayangkan. Pasukan Warkah akan menghubungi anda di WhatsApp untuk berbincang tentang reka bentuk dan harga.")),
      open >= 3 ? h("div", { class: "hh-banner warn", role: "status" }, h("span", { class: "msg" }, t("Anda sudah ada tiga permintaan yang sedang menunggu."))) : null,
      field(t("Nama"), name), field(t("Nombor WhatsApp"), phone, t("Kami akan menghubungi anda di nombor ini.")), field(t("Tarikh majlis (pilihan)"), date),
      field(t("Huraikan reka bentuk yang anda mahu"), brief), field(t("Contoh yang anda suka"), links), err, send),
    list)));
}
