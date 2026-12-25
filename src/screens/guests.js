import { confirmDialog } from "../lib/confirm.js";
import { h, icon, toast } from "../lib/dom.js";
import { isSignedOut } from "../lib/session.js";
import { getLang, t } from "../lib/i18n.js";
import { removalText } from "../lib/card-form.js";

// /app/cards/<id>/guests: what guests sent from the published card: RSVPs (with names), wishes and gift claims, with a spreadsheet file of each.
// Guests write to the card directly (/api/g/<slug>/...); only the card's owner reads the names, here.
const when = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("ms-MY", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); };

export async function guestsView(ctx, id) {
  const { api, go, show, page, header, waiting, signIn } = ctx;
  const back = Object.assign(() => go(`/app/cards/${id}`), { label: t("Urus kad") });
  show(waiting(t("Tetamu")));
  let data, card;
  try { [data, card] = await Promise.all([api.getGuests(id), api.getCard(id)]); } catch (e) {
    if (isSignedOut(e)) return signIn();
    show(page(header(t("Ucapan & RSVP"), back), h("div", { class: "notice error", role: "alert" }, icon("alert"), h("span", { class: "msg" }, h("strong", {}, e?.status === 404 ? t("Kad ini tidak ditemui.") : t("Tidak dapat memuatkan senarai tetamu.")))), h("div", { class: "actions" }, h("button", { class: "btn light", onclick: () => guestsView(ctx, id) }, t("Cuba lagi")))));
    return;
  }
  let tab = "rsvps";
  let term = "";
  const live = card.card.status === "live";

  // Four different numbers: people coming (the sum of party sizes), attending replies, declining replies, wishes.
  const stat = (n, label, unit) => h("div", { class: "gst-stat" }, h("strong", {}, String(n)), h("span", {}, label), h("small", {}, unit));
  const stats = h("div", { class: "gst-stats" });
  const drawStats = () => stats.replaceChildren(
    stat(data.stats.guests, t("Tetamu akan hadir"), t("orang")), stat(data.stats.attending, t("RSVP hadir"), t("jawapan")), stat(data.stats.notAttending, t("Tidak hadir"), t("jawapan")), stat(data.wishes.length, t("Ucapan"), t("mesej")));

  const list = h("div", { class: "gst-list" });
  const tabs = h("div", { class: "chips", role: "tablist", "aria-label": t("Paparan") });
  const csv = h("a", { class: "btn light slim", download: "", href: "#" }, icon("download"), t("Muat turun CSV"));
  const match = (...parts) => !term || parts.join(" ").toLowerCase().includes(term);

  // Which family the guest is from; RSVPs from cards published before this have none, and show nothing.
  const sideLabel = (side) => side === "Lelaki" ? t("Pihak Lelaki") : side === "Perempuan" ? t("Pihak Perempuan") : "";
  const row = (title, sub, extra) => h("div", { class: "gst-row" }, h("div", { class: "gst-main" }, h("strong", {}, title), sub ? h("span", { class: "quiet" }, sub) : null), extra || null);
  const remove = (kind, entry) => h("button", { type: "button", class: "linkbtn", onclick: async () => {
    const gift = kind === "gifts";
    if (!(await confirmDialog({ title: gift ? t("Padam pilihan hadiah?") : t("Padam RSVP?"),
      text: entry.name + " · " + (gift ? t("Hadiah ini boleh dipilih semula. Tindakan ini kekal.") : t("Jumlah tetamu akan berubah. Tindakan ini kekal.")),
      confirmLabel: t("Padam"), danger: true }))) return;
    try { await api.deleteGuest(id, kind, entry.id); await guestsView(ctx, id); }
    catch (e) { if (isSignedOut(e)) return signIn(); toast(t("Tidak dapat memadam. Cuba lagi."), "alert"); }
  } }, t("Padam"), giftName(kind, entry));
  function giftName(kind, entry) { return kind === "gifts" ? " · " + entry.name : ""; }
  const draw = () => {
    for (const b of tabs.children) { b.setAttribute("aria-pressed", String(b.dataset.tab === tab)); b.setAttribute("aria-selected", String(b.dataset.tab === tab)); }
    csv.href = `/api/cards/${encodeURIComponent(id)}/guests.csv?kind=${tab}`;
    let rows = [];
    if (tab === "rsvps") rows = data.rsvps.filter((r) => match(r.name, r.attendance, sideLabel(r.side))).map((r) => row(r.name, `${r.attendance === "Hadir" ? t("Hadir") : t("Tidak hadir")}${r.attendance === "Hadir" ? ` · ${t("{n} tetamu", { n: r.guests })}` : ""}${r.side ? ` · ${sideLabel(r.side)}` : ""} · ${when(r.createdAt)}`, remove("rsvps", r)));
    if (tab === "wishes") rows = data.wishes.filter((w) => match(w.name, w.message)).map((w) => row(w.name, `${w.message} · ${when(w.createdAt)}`,
      h("button", { type: "button", class: "linkbtn", "aria-label": t("Padam ucapan daripada {name}", { name: w.name }), onclick: async () => {
        if (!(await confirmDialog({ title: t("Padam ucapan ini?"), text: `${w.name}: ${w.message}`, confirmLabel: t("Padam"), danger: true }))) return;
        try { await api.deleteWish(id, w.id); data.wishes = data.wishes.filter((x) => x.id !== w.id); drawStats(); draw(); toast(t("Ucapan dipadam")); }
        catch (e) { if (isSignedOut(e)) return signIn(); toast(t("Tidak dapat memadam. Cuba lagi."), "alert"); }
      } }, t("Padam"))));
    if (tab === "gifts") rows = data.gifts.filter((g) => match(g.title, ...g.claims.map((k) => k.name))).map((g) => row(g.title, g.claims.length ? g.claims.map((k) => k.name).join(", ") : t("Belum dipilih"), h("div", { class: "actions" }, ...g.claims.map(k => remove("gifts", k)))));
    const none = term
      ? h("div", { class: "empty" }, h("strong", {}, t("Tiada padanan untuk “{q}”.", { q: term })), h("button", { type: "button", class: "btn light slim", onclick: () => { search.value = ""; term = ""; draw(); } }, t("Kosongkan carian")))
      : h("div", { class: "empty" }, h("strong", {}, tab === "wishes" ? t("Belum ada ucapan.") : tab === "gifts" ? t("Belum ada hadiah dipilih.") : t("Belum ada RSVP.")),
          h("p", {}, live ? t("Tetamu menjawab melalui butang RSVP pada kad anda. Jawapan muncul di sini serta-merta.") : t("Selepas kad diterbitkan, tetamu menjawab melalui butang RSVP pada kad dan jawapan mereka muncul di sini.")));
    list.replaceChildren(...(rows.length ? rows : [none]));
  };
  for (const [key, label] of [["rsvps", t("RSVP")], ["wishes", t("Ucapan")], ["gifts", t("Hadiah")]]) {
    if (key === "gifts" && data.gifts.length === 0) continue;
    tabs.append(h("button", { type: "button", class: "chip", role: "tab", "data-tab": key, onclick: () => { tab = key; draw(); } }, label));
  }
  const search = h("input", { type: "search", placeholder: t("Cari nama"), "aria-label": t("Cari nama"), oninput: () => { term = search.value.trim().toLowerCase(); draw(); } });
  const refresh = h("button", { type: "button", class: "btn light slim", onclick: () => guestsView(ctx, id) }, t("Muat semula"));

  drawStats(); draw();
  let board = null;
  if (live) { try { const pub = await api.getCardPublish(id); if (pub?.url) board = h("a", { class: "btn primary slim", href: new URL("admin/", pub.url).href, target: "_blank", rel: "noopener noreferrer" }, t("Buka Papan RSVP"), icon("share")); } catch { /* the account view still works */ } }
  show(page(header(t("Ucapan & RSVP"), back, board, card.card.names || ""),
    h("div", { class: "gst" },
      live ? null : h("div", { class: "notice warning", role: "status" }, icon("alert"), h("span", { class: "msg" }, h("strong", {}, t("Kad ini belum diterbitkan")), h("span", {}, t("Tetamu belum boleh menghantar apa-apa. Jawapan yang sudah diterima kekal di sini.")))),
      card.card.removesAt ? h("div", { class: "notice warning", role: "status" }, icon("clock"), h("span", { class: "msg" }, h("span", {}, removalText(card.card, getLang())))) : null,
      stats, h("p", { class: "small quiet" }, t("Tetamu akan hadir mengira orang (jumlah tetamu dalam setiap jawapan hadir). RSVP hadir dan tidak hadir mengira jawapan.")),
      h("div", { class: "gst-bar" }, tabs, h("div", { class: "actions" }, csv, refresh)),
      h("label", { class: "search" }, icon("search"), search), list)));
}
