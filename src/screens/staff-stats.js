// Staff screen, Ringkasan and Analitik (GET /api/admin/stats?days=7|30|90|all, api/src/lib/admin-stats.ts). Counts only, no customer details.
// Ringkasan: the work waiting (from Kerja's numbers) and the last 30 days at a glance. Analitik: the same over a chosen period, and the rest:
// revenue by product and package, the customer journey, payment outcomes, designs, languages, the weddings ahead, guests and delivery times.
import { h } from "../lib/dom.js";
import { isSignedOut } from "../lib/session.js";
import { t } from "../lib/i18n.js";
import { designFor, loadDesigns } from "../lib/catalog.js";
import { LANGS, RM, chips, columns, errorLine, fmtBucket, hbars, kpi, loadingLine, num, panel, pct, productName, split } from "../lib/staff-kit.js";

const periodName = (p) => (p === "all" ? t("sepanjang masa") : t("{n} hari", { n: p }));

/** Ringkasan: what is waiting, then the last 30 days. `work` arrives from Kerja's call (shared), `leads` from a one-row leads call. */
export function summaryTab({ api, signIn, gotoTab }) {
  const el = h("div", { class: "stf-tab" });
  const workBox = h("div", { class: "stf-work" }, loadingLine());
  const statsBox = h("div", { class: "stf-dash" });
  el.append(workBox, statsBox);
  let work = null, hot = null;

  function drawWork() {
    if (!work) return;
    const c = work.counts, o = work.other;
    const job = (n, label, tone, go) => h("button", { type: "button", class: `stf-job${n ? " due" : ""}${n && tone ? " " + tone : ""}`, onclick: go }, h("strong", {}, String(n)), h("span", {}, label));
    workBox.replaceChildren(
      h("div", { class: "stf-dash-head" }, h("h2", { class: "sec" }, t("Kerja tertunggak")), h("span", { class: "muted" }, t("{n} tempahan berbayar belum siap", { n: c.total }))),
      h("div", { class: "stf-work-grid" },
        job(c.overdue, t("Lewat daripada janji"), "overdue", () => gotoTab("kerja", "overdue")),
        job(c.soon, t("Hampir tiba masa"), "soon", () => gotoTab("kerja", "soon")),
        job(c.toSend, t("Draf untuk dihantar"), "", () => gotoTab("kerja", "send")),
        job(c.withCustomer, t("Menunggu jawapan pelanggan"), "", () => gotoTab("kerja", "customer")),
        job(c.toDeliver, t("Sedia untuk dihantar atau dipos"), "", () => gotoTab("kerja", "deliver")),
        job(c.websites, t("Kad dibayar, belum diterbitkan"), "", () => gotoTab("kerja")),
        job(o.requests.new, t("Permintaan Reka Khas baharu"), "", () => gotoTab("permintaan")),
        job(o.payments.length, t("Bayaran gagal (7 hari)"), "", () => gotoTab("kerja")),
        job(o.builds.length, t("Binaan gagal"), "", () => gotoTab("kerja")),
        hot === null ? null : job(hot, t("Prospek hangat"), "", () => gotoTab("prospek"))));
  }

  async function load() {
    api.adminLeads("?filter=hot&limit=1").then((r) => { hot = r.counts.hot; drawWork(); }).catch(() => {});
    let s;
    if (!statsBox.childElementCount) statsBox.append(loadingLine());
    try { s = await api.adminStats(30); } catch (e) { if (isSignedOut(e)) return signIn(); statsBox.replaceChildren(errorLine(t("Tidak dapat memuatkan ringkasan."), load)); return; }
    const f = s.funnel;
    statsBox.replaceChildren(
      h("div", { class: "stf-dash-head" }, h("h2", { class: "sec" }, t("30 hari lalu")), h("span", { class: "muted" }, `${fmtBucket(s.from)} – ${fmtBucket(s.to)}`)),
      h("div", { class: "stf-kpis" },
        kpi(RM(s.totals.todaySen), t("Jualan hari ini")),
        kpi(RM(s.totals.windowSen), t("Jualan 30 hari"), t("{n} pesanan", { n: s.totals.windowOrders })),
        kpi(String(num(s.totals.signups)), t("Pendaftaran baharu"), t("{n} semua", { n: num(s.totals.users) })),
        kpi(String(num(s.totals.created)), t("Kad dicipta")),
        kpi(String(num(s.totals.published)), t("Kad diterbitkan"), t("{n} sedang live", { n: num(s.totals.live) })),
        kpi(String(num(s.guests.rsvps)), t("RSVP tetamu"), t("{n} ucapan", { n: num(s.guests.wishes) }))),
      h("div", { class: "stf-chart" },
        h("div", { class: "stf-chart-head" }, h("b", {}, t("Jualan sehari")), h("span", { class: "muted" }, t("Kad {a} · PDF {b} · Cetak {c} · Video {d}", { a: RM(s.sales.card.sen), b: RM(s.sales.pdf.sen), c: RM(s.sales.print.sen), d: RM(s.sales.video.sen) }))),
        columns(s.series.revenueSen, s.days, t("Jualan sehari, 30 hari"), RM),
        h("div", { class: "stf-chart-head" }, h("b", {}, t("Kad baharu sehari"))), columns(s.series.cards, s.days, t("Kad baharu sehari, 30 hari"))),
      h("div", { class: "stf-funnel" }, h("b", {}, t("Daripada kad yang dicipta dalam 30 hari")),
        ...[["digital", t("Kad laman web")], ["pdf", t("PDF")], ["print", t("Kad cetak")], ["video", t("Video gerak")]].filter(([k]) => f[k]?.created).map(([k, label]) => h("div", { class: "stf-fn-row" },
          h("span", {}, label), h("span", {}, t("{n} dicipta", { n: f[k].created })), h("span", {}, t("{n} dibayar ({p})", { n: f[k].paid, p: pct(f[k].paid, f[k].created) })),
          k === "digital" ? h("span", {}, t("{n} diterbitkan ({p})", { n: f[k].live, p: pct(f[k].live, f[k].created) })) : h("span", {})))),
      h("div", { class: "cd-pv-acts" }, h("button", { type: "button", class: "btn light slim", onclick: () => gotoTab("analitik") }, t("Lihat semua analitik"))));
  }

  return { el, load, setWork(w) { work = w; drawWork(); } };
}

/** Analitik: a period switch and every chart, each with its numbers written out. */
export function analyticsTab({ api, signIn }) {
  const el = h("div", { class: "stf-tab" });
  let period = 30, designs = [];
  const body = h("div", { class: "stf-analytics" });
  loadDesigns().then((d) => { designs = d; }).catch(() => {});

  async function load() {
    body.replaceChildren(loadingLine());
    draw(null);
    let s;
    try { s = await api.adminStats(period); } catch (e) { if (isSignedOut(e)) return signIn(); body.replaceChildren(errorLine(t("Tidak dapat memuatkan analitik."), load)); return; }
    draw(s);
  }

  function draw(s) {
    el.replaceChildren(
      h("div", { class: "stf-tab-head" }, h("h2", { class: "sec" }, t("Analitik")),
        h("span", { class: "muted" }, s ? `${fmtBucket(s.from)} – ${fmtBucket(s.to)} · ${t("bayaran ujian tidak dikira")}` : "")),
      chips([{ key: 7, label: t("7 hari") }, { key: 30, label: t("30 hari") }, { key: 90, label: t("90 hari") }, { key: "all", label: t("Sepanjang masa") }], period, (k) => { period = k; load(); }, t("Tempoh")),
      body);
    if (s) body.replaceChildren(...charts(s));
  }

  function charts(s) {
    const tot = s.totals, per = periodName(s.period), j = s.journey, p = s.payments;
    const by = s.bucket === "month" ? t("sebulan") : t("sehari");
    const products = [["card", t("Kad laman web")], ["pdf", t("PDF")], ["video", t("Video gerak")], ["print", t("Kad bercetak")]];
    const steps = [["signups", t("Mendaftar")], ["created", t("Mencipta kad")], ["complete", t("Butiran lengkap")], ["preview", t("Pratonton")], ["checkout", t("Mula bayar")], ["paid", t("Membayar")], ["published", t("Menerbitkan kad laman web")]];
    const lg = s.liveGuests;
    return [
      h("div", { class: "stf-kpis" },
        kpi(RM(tot.windowSen), t("Jualan"), per),
        kpi(num(tot.windowOrders), t("Pesanan"), t("{n} sepanjang masa", { n: num(tot.orders) })),
        kpi(RM(tot.aovSen), t("Purata nilai pesanan")),
        kpi(p.successPct === null ? "–" : `${p.successPct}%`, t("Bayaran berjaya"), t("{a} daripada {b} cubaan", { a: p.paid, b: p.total })),
        kpi(num(tot.signups), t("Pendaftaran baharu"), t("{n} semua", { n: num(tot.users) })),
        kpi(num(tot.published), t("Kad diterbitkan"), t("{n} sedang live", { n: num(tot.live) }))),
      panel(t("Jualan {by}", { by }), RM(tot.windowSen), columns(s.series.revenueSen, s.days, t("Jualan {by}", { by }), RM)),
      h("div", { class: "stf-grid2" },
        panel(t("Jualan mengikut produk"), null, hbars(products.map(([k, label]) => ({ label, value: s.sales[k].sen, note: t("{n} pesanan", { n: s.sales[k].orders }) })), { fmt: RM })),
        panel(t("Pakej kad laman web"), t("naik taraf dikira sebagai Premium"), hbars([["basic", "Asas"], ["full", "Premium"]].map(([k, label]) => ({ label, value: s.tiers[k].sen, note: t("{n} pesanan", { n: s.tiers[k].orders }) })), { fmt: RM }))),
      panel(t("Perjalanan pelanggan"), t("orang yang mendaftar dalam tempoh ini, mengikut langkah paling jauh"),
        h("div", { class: "stf-steps-chart", role: "list" }, ...steps.map(([k, label], i) => {
          const v = j[k], prev = i ? j[steps[i - 1][0]] : v;
          return h("div", { class: "stf-step", role: "listitem" },
            h("span", { class: "stf-hbar-l" }, label),
            h("span", { class: "stf-hbar-t" }, h("i", { style: `width:${j.signups ? (v / j.signups) * 100 : 0}%` })),
            h("span", { class: "stf-hbar-v" }, num(v), h("small", {}, ` · ${pct(v, j.signups)}`)),
            h("small", { class: "stf-step-c" }, i ? t("{p} daripada langkah sebelum", { p: pct(v, prev) }) : ""));
        })),
        j.unchecked ? h("p", { class: "muted" }, t("{n} draf terlalu banyak untuk disemak; dikira sebagai belum lengkap.", { n: j.unchecked })) : null),
      h("div", { class: "stf-grid2" },
        panel(t("Hasil bayaran"), t("setiap halaman bayaran yang dibuka"),
          split([{ label: t("Berjaya"), value: p.paid, cls: "ok" }, { label: t("Gagal atau dibatalkan"), value: p.failed, cls: "bad" }, { label: t("Ditinggalkan (belum selesai)"), value: p.pending, cls: "rest" }], t("Hasil bayaran")),
          h("table", { class: "stf-table" }, h("thead", {}, h("tr", {}, h("th", {}, t("Produk")), h("th", {}, t("Berjaya")), h("th", {}, t("Gagal")), h("th", {}, t("Ditinggalkan")))),
            h("tbody", {}, ...products.filter(([k]) => p.byKind[k]).map(([k, label]) => h("tr", {}, h("td", {}, label), h("td", {}, String(p.byKind[k].paid)), h("td", {}, String(p.byKind[k].failed)), h("td", {}, String(p.byKind[k].pending))))))),
        panel(t("Prestasi penghantaran"), t("hari bekerja dari bayaran hingga siap"),
          h("table", { class: "stf-table" }, h("thead", {}, h("tr", {}, h("th", {}, t("Produk")), h("th", {}, t("Siap")), h("th", {}, t("Purata")), h("th", {}, t("Tepat masa")), h("th", {}, t("Janji")))),
            h("tbody", {}, ...["pdf", "video", "print"].map((k) => { const d = s.delivery[k]; return h("tr", {}, h("td", {}, productName(k)), h("td", {}, String(d.n)),
              h("td", {}, d.avgDays === null ? "–" : t("{n} hari", { n: d.avgDays })), h("td", { class: d.onTimePct !== null && d.onTimePct < 80 ? "bad" : "" }, d.onTimePct === null ? "–" : `${d.onTimePct}%`), h("td", {}, `${d.min}–${d.max}`)); }))))),
      h("div", { class: "stf-grid2" },
        panel(t("Rekaan popular"), t("kad dicipta dalam tempoh ini; bahagian gelap sudah dibayar"),
          s.designs.length ? hbars(s.designs.map((d) => { const x = designFor(designs, d.theme); return { label: x ? `${x.name}${x.code && x.label ? " · " + x.label : ""}` : d.theme, value: d.created, part: d.paid }; }), { partLabel: t("dibayar") }) : h("p", { class: "muted" }, t("Tiada kad dalam tempoh ini."))),
        panel(t("Bahasa kad"), t("kad dicipta dalam tempoh ini"),
          s.languages.length ? hbars(s.languages.map((l) => ({ label: LANGS[l.lang] || l.lang, value: l.n, note: pct(l.n, s.languages.reduce((a, x) => a + x.n, 0)) }))) : h("p", { class: "muted" }, t("Tiada kad dalam tempoh ini.")))),
      panel(t("Majlis akan datang"), t("kad mengikut bulan majlis, 12 bulan ke hadapan; bahagian gelap sudah dibayar"), eventChart(s.events)),
      panel(t("Tetamu pada kad terbit"), t("semua kad yang sedang live"),
        h("div", { class: "stf-kpis" },
          kpi(num(lg.rsvps), t("Jawapan RSVP"), lg.live ? t("{n} sekad", { n: Math.round((lg.rsvps / lg.live) * 10) / 10 }) : ""),
          kpi(num(lg.guests), t("Tetamu hadir"), t("{n} tidak hadir", { n: num(lg.declined) })),
          kpi(num(lg.wishes), t("Ucapan"), t("{n} dalam tempoh ini", { n: num(s.guests.wishes) })),
          kpi(num(lg.gifts), t("Hadiah ditempah")),
          kpi(num(lg.live), t("Kad sedang live")),
          kpi(num(s.guests.rsvps), t("RSVP dalam tempoh ini"))))
    ];
  }

  /** The next 12 months as columns: all cards (grey) with the paid ones (ink) inside, the numbers under each. */
  function eventChart(events) {
    const max = Math.max(1, ...events.map((e) => e.n));
    return h("div", { class: "stf-months", role: "list" }, ...events.map((e) => h("div", { class: "stf-month", role: "listitem", title: `${fmtBucket(e.month)}: ${e.n} · ${t("dibayar")} ${e.paid}` },
      h("span", { class: "stf-month-col" }, h("i", { style: `height:${(e.n / max) * 100}%` }, h("b", { style: `height:${e.n ? (e.paid / e.n) * 100 : 0}%` }))),
      h("strong", {}, String(e.n)), h("small", {}, fmtBucket(e.month)))));
  }

  return { el, load };
}
