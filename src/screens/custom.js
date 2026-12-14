import { h } from "../lib/dom.js";
import { isSignedOut } from "../lib/session.js";
import { t } from "../lib/i18n.js";

// Customers can still check past Reka Khas requests.
const STATUS = { new: "Baharu, belum dibalas", talking: "Sedang berbincang", accepted: "Diterima", declined: "Tidak dapat diteruskan", done: "Siap" };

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

  const list = requests.length ? h("section", { class: "cd-req-list" }, h("h2", { class: "sec" }, t("Permintaan anda")),
    ...requests.map((r) => h("article", { class: "cd-req" }, h("div", { class: "cd-top" }, h("strong", {}, r.name), h("span", { class: `cd-badge ${r.status}` }, t(STATUS[r.status] || r.status))), h("p", { class: "muted cd-small" }, r.brief.length > 160 ? `${r.brief.slice(0, 160)}…` : r.brief)))) : null;

  show(wide(page(header(t("Reka Khas"), back),
    h("p", { class: "page-pad" }, t("Permintaan Reka Khas baharu ditutup buat masa ini.")),
    list)));
}
