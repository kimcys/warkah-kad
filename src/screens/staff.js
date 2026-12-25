import { confirmDialog } from "../lib/confirm.js";
import { h, icon, toast } from "../lib/dom.js";
import { isSignedOut } from "../lib/session.js";
import { t } from "../lib/i18n.js";
import { installAdminButton } from "../lib/pwa.js";
import { workTab } from "./staff-work.js";
import { leadsTab } from "./staff-leads.js";
import { summaryTab, analyticsTab } from "./staff-stats.js";

// Staff tool at /app/admin, in tabs (a left column on wide screens, a row of pills on phones; ?t= keeps the open one):
//   Ringkasan   the work waiting and the last 30 days                       (staff-stats.js)
//   Kerja       paid orders to deliver, oldest first, and the rest to check  (staff-work.js)
//   Prospek     unpaid cards most likely to buy                              (staff-leads.js)
//   Analitik    sales, the customer journey, designs, guests, delivery times (staff-stats.js)
//   Kad         find a card, set its package and add-ons, mark it paid (offline payment)
//   Permintaan  Reka Khas requests
// Only accounts with the admin role get past the server (api/src/routes/admin.ts); this screen also refuses everyone else.
const STATUS = { draft: "Draf", paid: "Sudah dibayar", live: "Diterbitkan" };
const DOT = { draft: "#B98A3E", paid: "#2F7A4E", live: "#2F7A4E" };

export async function staffView(ctx) {
  const { api, go, show, page, header, signIn, wide } = ctx;
  const back = () => go("/app/cards");
  if (api.user?.role !== "admin") {
    show(page(header(t("Aktifkan kad"), back), h("p", { class: "muted center pad2" }, t("Halaman ini hanya untuk admin."))));
    return;
  }

  const results = h("div", { class: "stf-list" });
  const count = h("p", { class: "stf-count", role: "status" });
  const query = h("input", { class: "stf-in", type: "text", inputmode: "search", enterkeyhint: "search", placeholder: t("cth. aiman@gmail.com, aiman-alyana"), autocomplete: "off", "aria-label": t("Cari") });
  const clear = h("button", { type: "button", class: "stf-clear", "aria-label": t("Kosongkan"), hidden: true, onclick: () => { query.value = ""; clear.hidden = true; search(); query.focus(); } }, icon("close"));
  let tiers = [];
  let addons = [];   // [{ key, label, priceRM }] the add-ons that exist
  let open = "";
  let seq = 0;

  /** One card, as a row: who, which address, which tier and state; opened it has the two actions. */
  function cardRow(c0, only) {
    const row = h("section", { class: "stf-row" });
    let card = c0;
    const draw = () => {
      const isOpen = only || open === card.id;
      const tierLabel = (tiers.find((x) => x.id === card.tier)?.label || t("Reka Khas")) + (card.addons?.length ? ` + ${card.addons.map((k) => addons.find((a) => a.key === k)?.label || k).join(", ")}` : "");
      row.replaceChildren(
        h("button", { type: "button", class: "stf-head", "aria-expanded": String(isOpen), onclick: () => { open = open === card.id ? "" : card.id; redraw(); } },
          h("span", { class: "stf-t" }, h("b", {}, card.names || card.slug), h("small", {}, `${card.ownerEmail} · /${card.slug}`)),
          h("span", { class: "stf-st" }, h("i", { style: `background:${DOT[card.status] || "#B98A3E"}` }), `${tierLabel} · ${STATUS[card.status] ? t(STATUS[card.status]) : card.status}`)),
        isOpen ? body() : null);
    };
    function body() {
      const err = h("p", { class: "err", role: "alert" });
      const select = h("select", { "aria-label": t("Pakej") },
        card.tier === "custom" ? h("option", { value: "custom", selected: true }, t("Reka Khas")) : null,
        ...tiers.map((x) => h("option", { value: x.id, selected: x.id === card.tier }, x.label)));
      const save = async (patch, done) => {
        err.textContent = "";
        try { const res = await api.adminSetCard(card.id, patch); card = { ...card, ...res.card }; toast(done, "check"); draw(); }
        catch (e) { if (isSignedOut(e)) return signIn(); console.error(e); err.textContent = t("Tidak dapat menyimpan. Cuba lagi."); }
      };
      // add-ons are bought on top of Asas; Penuh and Reka Khas already include them
      const boxes = addons.map((a) => ({ key: a.key, box: h("input", { type: "checkbox", checked: (card.addons || []).includes(a.key), "aria-label": a.label }), label: a.label }));
      const picked = () => (select.value === "basic" ? boxes.filter((b) => b.box.checked).map((b) => b.key) : []);
      const addonRow = h("div", { class: "stf-f" }, h("span", {}, t("Tambah-an (untuk Asas sahaja)")),
        ...boxes.map((b) => h("label", { class: "stf-check" }, b.box, b.label)));
      const sync = () => { for (const b of boxes) b.box.disabled = select.value !== "basic"; addonRow.hidden = select.value !== "basic"; };
      select.addEventListener("change", sync); sync();
      const chosenPlan = () => select.value === "custom" ? {} : { tier: select.value, addons: picked() };
      const setTier = h("button", { class: "btn light slim", type: "button", disabled: select.value === "custom", onclick: () => save(chosenPlan(), t("Pakej disimpan")) }, t("Simpan pakej"));
      select.addEventListener("change", () => { setTier.disabled = select.value === "custom"; });
      const markPaid = card.status === "draft"
        ? h("button", { class: "btn primary slim", type: "button", onclick: async () => {
            const tierLabel = tiers.find((x) => x.id === select.value)?.label || select.value;
            if (!(await confirmDialog({ title: t("Tandakan sudah dibayar?"), text: `${card.ownerEmail}\n/${card.slug}\n${t("Pakej")}: ${tierLabel}`, confirmLabel: t("Tandakan") }))) return;
            save({ ...chosenPlan(), paid: true }, t("Kad diaktifkan"));
          } }, icon("check"), t("Tandakan sudah dibayar"))
        : h("p", { class: "muted" }, card.status === "live" ? t("Kad ini sudah diterbitkan.") : t("Kad ini sudah dibayar. Pelanggan boleh menerbitkannya."));
      return h("div", { class: "stf-body" },
        h("div", { class: "stf-offer" }, h("label", { class: "stf-f" }, h("span", {}, t("Pakej")), select), addonRow, h("div", { class: "cd-pv-acts" }, setTier, markPaid), err));
    }
    const redraw = () => { for (const r of results.children) r.draw?.(); };
    row.draw = draw;
    draw();
    return row;
  }

  // search as you type: one answer at a time (a slow earlier answer never replaces a newer one); a single match opens by itself
  async function search() {
    const mine = ++seq; const q = query.value.trim();
    clear.hidden = !query.value;
    count.textContent = t("Mencari…");
    try {
      const found = await api.adminCards(q);
      if (mine !== seq) return;
      tiers = found.tiers;
      addons = found.addons || [];
      count.textContent = found.cards.length ? (q ? t("{n} padanan", { n: found.cards.length }) : t("{n} kad terbaru", { n: found.cards.length })) : "";
      results.replaceChildren(...(found.cards.length ? found.cards.map((c) => cardRow(c, found.cards.length === 1)) : [h("div", { class: "stf-none" }, h("span", {}, t("Tiada padanan untuk {q}.", { q: `“${q}”` })), h("small", {}, t("Semak ejaan, atau cari dengan e-mel atau alamat kad.")))]));
    } catch (e) {
      if (mine !== seq) return;
      if (isSignedOut(e)) return signIn();
      console.error(e);
      count.textContent = e.status === 403 ? t("Akaun ini bukan admin.") : t("Tidak dapat mencari. Cuba lagi.");
    }
  }
  let timer = 0;
  query.addEventListener("input", () => { clearTimeout(timer); clear.hidden = !query.value; timer = setTimeout(search, 250); });
  query.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); clearTimeout(timer); search(); } });

  // Reka Khas requests: who asked, how to reach them, where it stands, and a private note
  const REQ = { new: "Baharu", talking: "Sedang berbincang", accepted: "Diterima", declined: "Tidak diteruskan", done: "Siap" };
  const reqBox = h("div", { class: "stf-reqs" });
  async function drawRequests() {
    let r;
    try { r = await api.adminRequests(); } catch (e) { if (isSignedOut(e)) return signIn(); reqBox.replaceChildren(h("p", { class: "muted" }, t("Tidak dapat memuatkan permintaan Reka Khas."))); return; }
    const waiting = r.requests.filter((x) => x.status === "new" || x.status === "talking").length;
    reqBox.replaceChildren(h("div", { class: "stf-tab-head" }, h("h2", { class: "sec" }, t("Permintaan Reka Khas"), waiting ? h("span", { class: "stf-n" }, String(waiting)) : null)),
      ...(r.requests.length ? r.requests.map((x) => {
        const select = h("select", { "aria-label": t("Status") }, ...r.statuses.map((s) => h("option", { value: s, selected: s === x.status }, t(REQ[s]))));
        const note = h("input", { type: "text", maxlength: 500, value: x.adminNote || "", placeholder: t("Catatan untuk pasukan"), "aria-label": t("Catatan") });
        const save = h("button", { type: "button", class: "btn light slim", onclick: async () => {
          try { await api.adminPatchRequest(x.id, { status: select.value, adminNote: note.value }); toast(t("Disimpan"), "check"); drawRequests(); } catch (e) { if (isSignedOut(e)) return signIn(); toast(t("Tidak dapat menyimpan."), "alert"); }
        } }, t("Simpan"));
        return h("article", { class: "stf-req" },
          h("div", { class: "stf-req-top" }, h("strong", {}, x.name), h("span", { class: "muted" }, `${x.ownerEmail}${x.cardSlug ? ` · /${x.cardSlug}` : ""}`)),
          h("p", {}, x.brief), x.links ? h("p", { class: "muted" }, x.links) : null,
          h("div", { class: "cd-pv-acts" }, h("button", { type: "button", class: "btn light slim", onclick: async (event) => {
            const button = event.currentTarget;
            try {
              const { phone } = await api.requestContact(x.id);
              button.replaceWith(h("a", { class: button.className, href: "https://wa.me/" + phone.replace(/\D/g, ""), target: "_blank", rel: "noopener noreferrer" }, icon("whatsapp"), phone));
            } catch (e) { if (isSignedOut(e)) return signIn(); toast(t("Tidak dapat memuatkan nombor."), "alert"); }
          } }, t("Lihat WhatsApp {n}", { n: x.phone })), select, note, save));
      }) : [h("p", { class: "muted" }, t("Belum ada permintaan."))]));
  }

  // ----- the tabs
  const TABS = [["ringkasan", t("Ringkasan")], ["kerja", t("Kerja")], ["prospek", t("Prospek")], ["analitik", t("Analitik")], ["kad", t("Kad")], ["permintaan", t("Permintaan")]];
  const ctxTab = { api, signIn, gotoTab: (k, filter) => open_(k, filter) };
  const summary = summaryTab(ctxTab);
  const work = workTab({ ...ctxTab, onData: (d) => { summary.setWork(d); badge("kerja", d.counts.overdue || d.counts.total, d.counts.overdue ? "overdue" : ""); badge("permintaan", d.other.requests.new); } });
  const leads = leadsTab(ctxTab);
  const analytics = analyticsTab(ctxTab);
  const cardsPane = h("div", { class: "stf-tab" },
    h("div", { class: "stf-tab-head" }, h("h2", { class: "sec" }, t("Cari kad")),
      h("span", { class: "muted" }, t("Kad yang dibayar melalui CHIP aktif dengan sendirinya. Untuk bayaran di luar talian, cari pelanggan di sini dan tandakan kadnya sudah dibayar."))),
    h("div", { class: "stf-search" }, icon("search"), query, clear), count, results);
  const panes = {
    ringkasan: { el: summary.el, load: summary.load }, kerja: { el: work.el, load: work.load }, prospek: { el: leads.el, load: leads.load },
    analitik: { el: analytics.el, load: analytics.load }, kad: { el: cardsPane, load: search }, permintaan: { el: reqBox, load: drawRequests }
  };
  const loaded = new Set();
  const buttons = {};
  const nav = h("nav", { class: "stf-nav", "aria-label": t("Bahagian admin") }, ...TABS.map(([k, label]) => (buttons[k] = h("button", { type: "button", class: "stf-nav-b", "aria-current": "false", onclick: () => open_(k) }, h("span", {}, label), h("small", { class: "stf-nav-n", hidden: true })))));
  function badge(k, n, tone = "") { const b = buttons[k]?.querySelector(".stf-nav-n"); if (!b) return; b.hidden = !n; b.textContent = String(n || ""); b.className = `stf-nav-n${tone ? " " + tone : ""}`; }
  const stage = h("div", { class: "stf-stage" });
  let current = "";
  function open_(k, filter) {
    if (!panes[k]) k = "ringkasan";
    for (const [key, b] of Object.entries(buttons)) b.setAttribute("aria-current", key === k ? "page" : "false");
    stage.replaceChildren(panes[k].el);
    if (k === "kerja" && filter) work.filter(filter);
    if (!loaded.has(k) || current === k) { loaded.add(k); panes[k].load(); }
    current = k;
    const url = new URL(location.href);
    url.searchParams.set("t", k);
    history.replaceState(history.state, "", url.pathname + url.search);
    buttons[k].scrollIntoView?.({ block: "nearest", inline: "nearest" });
    if (k === "kad") requestAnimationFrame(() => query.focus());
    if (filter !== undefined || k !== "kad") window.scrollTo?.(0, 0);
  }

  show(wide(page(header(t("Admin"), back, installAdminButton()),
    h("div", { class: "stf stf-shell" }, nav, stage))));
  // Kerja's numbers are wanted on Ringkasan and on the tab itself, so it loads first whichever tab opens
  loaded.add("kerja"); work.load();
  open_(new URLSearchParams(location.search).get("t") || "ringkasan");
}
