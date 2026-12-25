// Staff screen, Prospek: accounts with unpaid cards, most likely to buy first (GET /api/admin/leads). The email is masked in the list; one
// address is shown on request, and the spreadsheet (with full emails) is exported, only by staff who signed in again lately (a recent second factor).
import { h, icon, toast } from "../lib/dom.js";
import { isSignedOut } from "../lib/session.js";
import { t } from "../lib/i18n.js";
import { designFor, loadDesigns } from "../lib/catalog.js";
import { LANGS, RM, ago, chips, errorLine, fmtDate, loadingLine, productName, tierName } from "../lib/staff-kit.js";

const PAGE = 25;

export function leadsTab({ api, signIn }) {
  const el = h("div", { class: "stf-tab" });
  let filter = "hot", sort = "score", designs = [], first = null, leads = [], total = 0, counts = null;
  const listEl = h("div", { class: "stf-leads" });
  const more = h("div", { class: "stf-more" });
  const status = h("p", { class: "stf-count", role: "status" });
  loadDesigns().then((d) => { designs = d; if (leads.length) drawList(); }).catch(() => {});

  async function fetchPage(offset) {
    return api.adminLeads(`?filter=${filter}&sort=${sort}&offset=${offset}&limit=${PAGE}`);
  }
  async function load() {
    if (!first) el.replaceChildren(loadingLine());
    status.textContent = t("Memuatkan…");
    try { first = await fetchPage(0); leads = first.leads; total = first.total; counts = first.counts; draw(); }
    catch (e) { if (isSignedOut(e)) return signIn(); console.error(e); el.replaceChildren(errorLine(t("Tidak dapat memuatkan prospek."), load)); }
  }

  async function exportCsv(button) {
    button.disabled = true;
    try {
      const blob = await api.adminLeadsCsv(filter);
      const a = h("a", { href: URL.createObjectURL(blob), download: `prospek-${filter}.csv` });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) { if (isSignedOut(e)) return signIn(); toast(t("Tidak dapat memuat turun."), "alert"); }
    button.disabled = false;
  }

  function stageBadges(c) {
    const out = [];
    if (c.failedAt) out.push(h("span", { class: "stf-due overdue" }, t("Bayaran gagal {when}", { when: ago(c.failedAt) })));
    if (c.checkoutAt) out.push(h("span", { class: "stf-due soon" }, t("Mula bayar {when}", { when: ago(c.checkoutAt) })));
    if (c.previewed) out.push(h("span", { class: "stf-due" }, c.previewRecent ? t("Pratonton minggu ini") : t("Pernah pratonton")));
    if (c.complete) out.push(h("span", { class: "stf-due" }, t("Butiran lengkap")));
    return out;
  }
  const eventLine = (c) => c.event === null ? t("Tarikh majlis belum diisi")
    : c.eventInDays < 0 ? t("Majlis {date} (sudah berlalu)", { date: fmtDate(Date.parse(c.event), true) })
    : t("Majlis {date} · {n} hari lagi", { date: fmtDate(Date.parse(c.event), true), n: c.eventInDays });

  function leadCard(a) {
    const mail = h("button", { type: "button", class: "linkbtn", onclick: async () => {
      mail.disabled = true;
      try { const { email } = await api.adminLeadContact(a.userId); mail.replaceWith(h("a", { class: "linkbtn", href: `mailto:${email}` }, icon("envelope"), email)); }
      catch (e) { mail.disabled = false; if (isSignedOut(e)) return signIn(); toast(t("Tidak dapat memuatkan e-mel."), "alert"); }
    } }, t("Tunjuk e-mel"));
    return h("article", { class: `stf-pros${a.hot ? " hot" : ""}` },
      h("div", { class: "stf-pros-top" },
        h("span", { class: "stf-line-t" }, h("b", {}, a.email), h("small", {}, `${t("Aktif {when}", { when: ago(a.lastActive) })} · ${t("{n} kad", { n: a.cards.length })}${a.valueSen ? " · " + t("nilai {rm}", { rm: RM(a.valueSen) }) : ""}`)),
        h("span", { class: "stf-score", title: t("Skor prospek") }, String(a.score)), mail),
      ...a.cards.map((c) => {
        const d = designFor(designs, c.theme);
        return h("div", { class: "stf-pros-card" },
          h("div", { class: "stf-pros-l" },
            h("b", {}, c.names || `/${c.slug}`),
            h("small", {}, [d?.name || c.theme || t("Tiada rekaan"), productName(c.product), c.product === "digital" ? tierName(c.tier) : null, LANGS[c.lang] || c.lang,
              c.valueSen ? (c.estimate ? t("dari {rm}", { rm: RM(c.valueSen) }) : RM(c.valueSen)) : null].filter(Boolean).join(" · ")),
            h("small", {}, eventLine(c), " · ", t("dikemas kini {when}", { when: ago(c.updatedAt) }))),
          h("div", { class: "stf-progress", title: t("Kemajuan {p}%", { p: c.progress }) }, h("span", {}, h("i", { style: `width:${c.progress}%` })), h("small", {}, `${c.progress}%`)),
          h("div", { class: "stf-pros-b" }, ...stageBadges(c)),
          h("a", { class: "btn light slim", href: `/app/cards/${encodeURIComponent(c.cardId)}` }, t("Buka kad")));
      }));
  }

  function drawList() {
    listEl.replaceChildren(...(leads.length ? leads.map(leadCard) : [h("div", { class: "stf-none" }, h("span", {}, t("Tiada prospek di sini.")),
      h("small", {}, filter === "hot" ? t("Tiada sesiapa memulakan bayaran atau pratonton dalam 7 hari lalu.") : t("Tiada kad yang belum dibayar.")))]));
    status.textContent = leads.length ? t("{a} daripada {b} akaun", { a: leads.length, b: total }) : "";
    more.replaceChildren(leads.length < total ? h("button", { type: "button", class: "btn light", onclick: async (ev) => {
      const b = ev.currentTarget; b.disabled = true;
      try { const next = await fetchPage(leads.length); leads = leads.concat(next.leads); total = next.total; drawList(); } catch (e) { b.disabled = false; if (isSignedOut(e)) return signIn(); toast(t("Tidak dapat memuatkan."), "alert"); }
    } }, t("Muat lagi")) : null);
  }

  function draw() {
    const sortSel = h("select", { class: "stf-select", "aria-label": t("Susun") },
      ...[["score", t("Paling berpotensi")], ["event", t("Majlis paling dekat")], ["recent", t("Aktif terkini")]].map(([k, l]) => h("option", { value: k, selected: k === sort }, l)));
    sortSel.addEventListener("change", () => { sort = sortSel.value; load(); });
    const exp = h("button", { type: "button", class: "btn light slim", onclick: (e) => exportCsv(e.currentTarget) }, icon("download"), t("Eksport CSV"));
    el.replaceChildren(
      h("div", { class: "stf-tab-head" }, h("h2", { class: "sec" }, t("Prospek")),
        h("span", { class: "muted" }, t("Akaun dengan kad yang belum dibayar, disusun mengikut kemungkinan membeli: kemajuan, pratonton, bayaran yang dimulakan, aktiviti dan tarikh majlis."))),
      h("div", { class: "stf-toolbar" },
        chips([{ key: "hot", label: t("Hangat"), n: counts.hot }, { key: "soon", label: t("Majlis dalam 60 hari"), n: counts.soon }, { key: "all", label: t("Semua"), n: counts.all }], filter, (k) => { filter = k; load(); }, t("Tapis")),
        h("div", { class: "stf-toolbar-r" }, sortSel, exp)),
      first.truncated ? h("p", { class: "muted" }, t("Hanya {n} kad yang paling baru dikemas kini dinilai.", { n: first.pool })) : null,
      status, listEl, more);
    drawList();
  }

  return { el, load };
}
