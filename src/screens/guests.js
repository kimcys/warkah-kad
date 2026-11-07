import { confirmDialog } from "../lib/confirm.js";
import { h, icon, toast } from "../lib/dom.js";
import { isSignedOut } from "../lib/session.js";
import { t } from "../lib/i18n.js";

// /app/cards/<id>/guests: what guests sent from the published card: RSVPs (with names), wishes and gift claims, with a spreadsheet file of each.
// Guests write to the card directly (/api/g/<slug>/...); only the card's owner reads the names, here.
const when = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("ms-MY", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); };

export async function guestsView(ctx, id) {
  const { api, go, show, page, header, waiting, signIn, wide } = ctx;
  const back = () => go(`/app/cards/${id}/terbit`);
  show(waiting(t("Tetamu")));
  let data, card;
  try { [data, card] = await Promise.all([api.getGuests(id), api.getCard(id)]); } catch (e) {
    if (isSignedOut(e)) return signIn();
    show(page(header(t("Tetamu"), back), h("p", { class: "err center pad2" }, e?.status === 404 ? t("Kad ini tidak ditemui.") : t("Tidak dapat memuatkan senarai tetamu.")), h("div", { class: "page-pad" }, h("button", { class: "btn light", onclick: () => guestsView(ctx, id) }, t("Cuba lagi")))));
    return;
  }
  let tab = "rsvps";
  let term = "";
  const live = card.card.status === "live";

  const stat = (n, label) => h("div", { class: "gst-stat" }, h("strong", {}, String(n)), h("span", {}, label));
  const stats = h("div", { class: "gst-stats" });
  const drawStats = () => stats.replaceChildren(
    stat(data.stats.guests, t("Tetamu akan hadir")), stat(data.stats.attending, t("RSVP hadir")), stat(data.stats.notAttending, t("RSVP tidak hadir")), stat(data.wishes.length, t("Ucapan")));

  const list = h("div", { class: "gst-list" });
  const tabs = h("div", { class: "cd-chips", role: "tablist" });
  const csv = h("a", { class: "btn light slim", download: "", href: "#" }, icon("download"), t("Muat turun (CSV)"));
  const match = (...parts) => !term || parts.join(" ").toLowerCase().includes(term);

  const row = (title, sub, extra) => h("div", { class: "gst-row" }, h("div", { class: "gst-main" }, h("strong", {}, title), sub ? h("span", { class: "muted" }, sub) : null), extra || null);
  const draw = () => {
    for (const b of tabs.children) { b.classList.toggle("on", b.dataset.tab === tab); b.setAttribute("aria-selected", String(b.dataset.tab === tab)); }
    csv.href = `/api/cards/${encodeURIComponent(id)}/guests.csv?kind=${tab}`;
    let rows = [];
    if (tab === "rsvps") rows = data.rsvps.filter((r) => match(r.name, r.attendance)).map((r) => row(r.name, `${r.attendance === "Hadir" ? t("Hadir") : t("Tidak hadir")}${r.attendance === "Hadir" ? ` · ${t("{n} tetamu", { n: r.guests })}` : ""} · ${when(r.createdAt)}`));
    if (tab === "wishes") rows = data.wishes.filter((w) => match(w.name, w.message)).map((w) => row(w.name, `${w.message} · ${when(w.createdAt)}`,
      h("button", { type: "button", class: "linkbtn", "aria-label": t("Padam ucapan daripada {name}", { name: w.name }), onclick: async () => {
        if (!(await confirmDialog({ title: t("Padam ucapan ini?"), text: `${w.name}: ${w.message}`, confirmLabel: t("Padam"), danger: true }))) return;
        try { await api.deleteWish(id, w.id); data.wishes = data.wishes.filter((x) => x.id !== w.id); drawStats(); draw(); toast(t("Ucapan dipadam")); }
        catch (e) { if (isSignedOut(e)) return signIn(); toast(t("Tidak dapat memadam. Cuba lagi."), "alert"); }
      } }, t("Padam"))));
    if (tab === "gifts") rows = data.gifts.filter((g) => match(g.title, ...g.claims.map((k) => k.name))).map((g) => row(g.title, g.claims.length ? g.claims.map((k) => k.name).join(", ") : t("Belum dipilih")));
    list.replaceChildren(...(rows.length ? rows : [h("p", { class: "muted center pad2" }, term ? t("Tiada padanan.") : t("Belum ada data."))]));
  };
  for (const [key, label] of [["rsvps", t("RSVP")], ["wishes", t("Ucapan")], ["gifts", t("Hadiah")]]) {
    tabs.append(h("button", { type: "button", class: "cd-chip", role: "tab", "data-tab": key, onclick: () => { tab = key; draw(); } }, label));
  }
  const search = h("input", { class: "gst-search", type: "text", inputmode: "search", placeholder: t("Cari nama"), "aria-label": t("Cari"), oninput: () => { term = search.value.trim().toLowerCase(); draw(); } });
  const refresh = h("button", { type: "button", class: "btn light slim", onclick: () => guestsView(ctx, id) }, t("Muat semula"));

  drawStats(); draw();
  show(wide(page(header(t("Tetamu"), back),
    h("div", { class: "gst" },
      live ? null : h("div", { class: "hh-banner warn", role: "status" }, h("span", { class: "msg" }, t("Kad ini tidak sedang diterbitkan, jadi tetamu belum boleh menghantar apa-apa. Jawapan yang sudah diterima kekal di sini."))),
      stats, h("div", { class: "gst-bar" }, tabs, h("div", { class: "cd-pv-acts" }, csv, refresh)), search, list))));
}
