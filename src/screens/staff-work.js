// Staff screen, Kerja: every paid order not yet delivered (GET /api/admin/work), oldest first, against the promised working days, with the next
// step on each (send the draft, record the answer, upload the PDF or video, record posting: the routes in api/src/routes/payments.ts), and the
// other things to look at: Reka Khas requests, payments that did not go through, failed builds, cards about to be removed, live cards on an old engine.
import { printSummary } from "../lib/pay-panel.js";
import { confirmDialog } from "../lib/confirm.js";
import { h, icon, toast } from "../lib/dom.js";
import { isSignedOut } from "../lib/session.js";
import { t } from "../lib/i18n.js";
import { RM, ago, chips, errorLine, fmtDate, loadingLine, productName, tierName } from "../lib/staff-kit.js";

const PROOF_KINDS = ["pdf", "video", "print"];

/** Where an order stands against its promise, as a badge: overdue, last days, days left. */
function dueBadge(x) {
  if (x.test) return h("span", { class: "stf-due test" }, t("ujian"));
  if (x.due === "waiting") return h("span", { class: "stf-due waiting" }, t("Jam dihentikan: menunggu pelanggan"));
  if (x.due === "overdue") return h("span", { class: "stf-due overdue" }, icon("alert"), t("Lewat {n} hari bekerja", { n: x.age - x.max }));
  if (x.due === "soon") return h("span", { class: "stf-due soon" }, x.age >= x.max ? t("Hari terakhir") : t("Tinggal {n} hari bekerja", { n: x.max - x.age }));
  return h("span", { class: "stf-due" }, t("Tinggal {n} hari bekerja", { n: x.max - x.age }));
}

/** The draft's rounds as a line: not sent, waiting for the customer, approved; with the amendments used. */
function proofLine(x) {
  if (x.delivered) return x.kind === "print" ? t("Sudah dipos") : t("Sudah dihantar");
  if (x.kind === "pdf" && !x.hasProof) return t("Tempahan lama: muat naik PDF terus");
  const rounds = t("Pindaan {n}/3", { n: x.amendments });
  if (x.proofState === "approved") return `${t("Disahkan pelanggan")} · ${rounds}`;
  if (x.proofState === "sent") return `${t("Draf dihantar, menunggu jawapan pelanggan")} · ${rounds}`;
  return x.amendments ? `${t("Pindaan sedang dibuat")} · ${rounds}` : t("Draf belum dihantar");
}

function steps(x) {
  const at = x.delivered ? 3 : x.proofState === "approved" ? 2 : x.proofState === "sent" ? 1 : 0;
  const names = [t("Draf"), t("Dihantar"), t("Disahkan"), x.kind === "print" ? t("Dipos") : t("Selesai")];
  return h("ol", { class: "stf-steps", "aria-label": t("Peringkat tempahan") }, ...names.map((n, i) => h("li", { class: i < at ? "done" : i === at ? "now" : "" }, n)));
}

/**
 * One order, as a card: who, what, how late, where the draft stands, and the next step as the main button.
 * `x` is a /work queue item, or a delivered payment (from /payments) shaped the same way.
 */
export function orderCard(x, { api, signIn, reload }) {
  const err = h("p", { class: "err", role: "alert" });
  const extra = h("div", { class: "stf-o-extra" });
  const fail = (e, text = t("Tidak dapat menyimpan. Muat semula untuk menyemak status tempahan.")) => { if (isSignedOut(e)) return signIn(); console.error(e); err.textContent = text; };

  const proof = (key, label, primary) => h("button", { class: `btn ${primary ? "primary" : "light"} slim`, type: "button", onclick: async (event) => {
    if (!(await confirmDialog({ title: label + "?", text: `${x.names || x.slug} · ${productName(x.kind)}`, confirmLabel: t("Rekod") }))) return;
    const button = event.currentTarget;
    button.disabled = true; err.textContent = "";
    try { await api.adminProof(x.id, key, x.amendments); toast(t("Disimpan"), "check"); await reload(); } catch (e) { button.disabled = false; fail(e); }
  } }, label);

  const upload = (video) => {
    const file = h("input", { type: "file", accept: video ? "video/mp4" : "application/pdf", hidden: true });
    const label = video ? (x.hasFile ? t("Ganti video") : t("Muat naik video")) : (x.hasFile ? t("Ganti PDF") : t("Muat naik PDF"));
    const pick = h("button", { type: "button", class: `btn ${x.delivered ? "light" : "primary"} slim`, onclick: () => file.click() }, label);
    file.addEventListener("change", async () => {
      const f = file.files?.[0]; if (!f) return;
      err.textContent = ""; pick.disabled = true; pick.textContent = t("Memuat naik…");
      try { await (video ? api.adminUploadVideo(x.id, f) : api.adminUploadPdf(x.id, f)); toast(video ? t("Video dihantar kepada pelanggan") : t("PDF dihantar kepada pelanggan"), "check"); await reload(); }
      catch (e) {
        if (isSignedOut(e)) return signIn();
        pick.disabled = false; pick.textContent = label;
        const code = e?.body?.error;
        err.textContent = code === "not_pdf" ? t("Fail ini bukan PDF.") : code === "not_mp4" ? t("Fail ini bukan MP4.") : code === "too_large" ? (video ? t("Fail terlalu besar (had 95 MB).") : t("Fail terlalu besar (had 30 MB).")) : code === "approval_required" ? t("Pelanggan belum mengesahkan draf.") : t("Tidak dapat memuat naik. Cuba lagi.");
      }
    });
    return [pick, file];
  };

  const post = () => {
    const track = h("input", { type: "text", class: "stf-track", value: x.tracking || "", placeholder: t("No. penjejakan (pilihan)"), maxlength: 60, "aria-label": t("No. penjejakan") });
    const go = h("button", { type: "button", class: `btn ${x.delivered ? "light" : "primary"} slim`, onclick: async () => {
      err.textContent = ""; go.disabled = true;
      try { await api.adminMarkPosted(x.id, track.value.trim()); toast(t("Ditanda sudah dipos"), "check"); await reload(); } catch (e) { go.disabled = false; fail(e, t("Tidak dapat menyimpan. Cuba lagi.")); }
    } }, x.delivered ? t("Kemas kini") : t("Tanda sudah dipos"));
    return [track, go];
  };

  // the details staff need to make the draft and send it: shown on request (a recent sign-in), as before
  const reveal = h("button", { class: "btn light slim", type: "button", onclick: async () => {
    reveal.disabled = true;
    try {
      const d = await api.orderDetails(x.id);
      const number = (d.proof?.whatsapp || d.delivery?.phone || "").replace(/\D/g, "").replace(/^0/, "60");
      const addr = d.delivery ? [d.delivery.name, d.delivery.phone, d.delivery.address, d.delivery.postcode, d.delivery.city, d.delivery.state].filter(Boolean).join(", ") : "";
      extra.replaceChildren(
        addr ? h("p", { class: "stf-addr" }, icon("place"), addr) : null,
        h("div", { class: "cd-pv-acts" },
          number ? h("a", { class: "btn light slim", target: "_blank", rel: "noopener noreferrer", href: `https://wa.me/${number}` }, icon("whatsapp"), t("Hubungi pelanggan melalui WhatsApp"), " · ", number) : null,
          x.kind === "video" && d.proof ? h("button", { type: "button", class: "btn light slim", onclick: async () => {
            try { await navigator.clipboard.writeText(JSON.stringify(d.proof, null, 1)); toast(t("Butiran disalin. Simpan sebagai order.json untuk film.py."), "check"); } catch { toast(t("Tidak dapat menyalin."), "alert"); }
          } }, icon("copy"), t("Salin butiran untuk video")) : null),
        d.proof ? h("details", {}, h("summary", {}, t("Lihat butiran asal")), printSummary(d.proof)) : null);
      reveal.remove();
    } catch (e) { reveal.disabled = false; if (isSignedOut(e)) return signIn(); toast(t("Tidak dapat memuatkan butiran."), "alert"); }
  } }, icon("eye"), t("Lihat butiran tempahan"));

  const acts = [];
  if (x.delivered) acts.push(...(x.kind === "print" ? post() : upload(x.kind === "video")));
  else if (x.next === "send") acts.push(proof("sent", x.kind === "video" ? t("Rekod draf video dihantar melalui WhatsApp") : t("Rekod PDF dihantar melalui WhatsApp"), true));
  else if (x.next === "approve") {
    acts.push(proof("approve", x.kind === "print" ? t("Pelanggan sahkan untuk cetakan") : x.kind === "video" ? t("Pelanggan sahkan video") : t("Pelanggan sahkan PDF"), true));
    if (x.amendments < 3) acts.push(proof("amend", t("Rekod permintaan pindaan")));
  } else if (x.next === "post") acts.push(...post());
  else if (x.next === "upload") acts.push(...upload(x.kind === "video"));
  if (!x.delivered) acts.push(reveal);

  const detail = [x.kind === "print" ? `${x.size} × ${x.quantity}` : x.kind === "pdf" ? `PDF ${x.size || ""}`.trim() : null, x.state, x.whatsapp ? `WhatsApp ${x.whatsapp}` : null, x.email].filter(Boolean).join(" · ");
  const promise = x.delivered ? `${t("Selesai")} ${fmtDate(x.deliveredAt)}` : x.test ? "" : t("Hari bekerja ke-{n} daripada {min}–{max}", { n: x.age, min: x.min, max: x.max }) + (x.paused ? "" : ` · ${t("Perlu siap {date}", { date: fmtDate(x.dueBy) })}`) + (x.waitDays ? ` · ${t("{n} hari menunggu pelanggan tidak dikira", { n: x.waitDays })}` : "");
  return h("article", { class: `stf-order ${x.delivered ? "done" : x.due || ""}` },
    h("div", { class: "stf-o-top" },
      h("span", { class: "stf-kind" }, productName(x.kind)),
      h("b", {}, x.names || x.slug),
      h("a", { href: `/app/cards/${encodeURIComponent(x.cardId)}`, class: "stf-slug" }, `/${x.slug}`),
      x.delivered ? h("span", { class: "badge live" }, x.kind === "print" ? t("Sudah dipos") : t("Sudah dihantar")) : dueBadge(x)),
    h("p", { class: "stf-o-meta" }, h("b", {}, RM(x.amountSen)), ` · ${t("dibayar")} ${fmtDate(x.paidAt)}`, promise ? ` · ${promise}` : ""),
    detail ? h("p", { class: "stf-o-meta muted" }, detail) : null,
    steps(x),
    h("p", { class: "stf-o-state" }, proofLine(x)),
    h("div", { class: "cd-pv-acts" }, ...acts), extra, err);
}

/** A delivered payment from /api/admin/payments, in the queue's shape. */
const fromPayment = (p) => ({ ...p, amountSen: Math.round(p.amountRM * 100), hasFile: p.hasPdf || p.hasVideo, delivered: true, next: p.kind === "print" ? "post" : "upload" });

export function workTab({ api, signIn, gotoTab, onData }) {
  const el = h("div", { class: "stf-tab" });
  let data = null, product = "all", state = "all", showDone = false, done = null, allSites = false;

  async function load() {
    if (!data) el.replaceChildren(loadingLine());
    try { data = await api.adminWork(); onData?.(data); draw(); }
    catch (e) { if (isSignedOut(e)) return signIn(); console.error(e); el.replaceChildren(errorLine(e.status === 403 ? t("Akaun ini bukan admin.") : t("Tidak dapat memuatkan senarai kerja."), load)); }
  }
  const reload = async () => { done = null; await load(); };

  function draw() {
    const d = data, c = d.counts;
    const real = d.queue;
    const inProduct = (x) => product === "all" || x.kind === product;
    const STATES = {
      all: () => true, overdue: (x) => x.due === "overdue", soon: (x) => x.due === "soon",
      send: (x) => x.next === "send", customer: (x) => x.proofState === "sent", deliver: (x) => x.next === "upload" || x.next === "post"
    };
    const list = product === "digital" ? [] : real.filter((x) => inProduct(x) && STATES[state](x));
    const n = (k) => real.filter((x) => inProduct(x) && !x.test && STATES[k](x)).length;
    const listEl = h("div", { class: "stf-orders" }, ...(list.length ? list.map((x) => orderCard(x, { api, signIn, reload })) : product === "digital" ? [] : [h("div", { class: "stf-none" }, h("span", {}, t("Tiada kerja di sini.")), h("small", {}, t("Semua tempahan berbayar dalam kumpulan ini sudah selesai.")))]));

    const sites = product === "all" || product === "digital" ? d.websites : [];
    const siteEl = sites.length ? h("section", { class: "stf-reqs" },
      h("h3", { class: "stf-h3" }, t("Kad laman web dibayar, belum diterbitkan"), h("span", { class: "stf-n" }, String(sites.length))),
      h("p", { class: "muted" }, t("Pelanggan menerbitkan kad sendiri. Hubungi mereka jika sudah lama.")),
      h("div", { class: "stf-rows" }, ...sites.slice(0, allSites || product === "digital" ? 100 : 5).map((x) => h("div", { class: "stf-line" },
        h("span", { class: "stf-line-t" }, h("b", {}, x.names || x.slug), h("small", {}, `${tierName(x.tier)} · ${x.email} · ${t("kemajuan {p}%", { p: x.progress ?? 0 })}${x.test ? " · " + t("ujian") : ""}`)),
        h("span", { class: `stf-due${x.days > 7 ? " soon" : ""}` }, t("Dibayar {when}", { when: ago(x.paidAt, d.now) })),
        h("a", { class: "btn light slim", href: `/app/cards/${encodeURIComponent(x.cardId)}` }, t("Buka kad"))))),
      sites.length > 5 && !allSites && product !== "digital" ? h("button", { type: "button", class: "linkbtn", onclick: () => { allSites = true; draw(); } }, t("Tunjuk semua {n}", { n: sites.length })) : null) : null;

    const doneBox = h("section", { class: "stf-reqs" });
    const drawDone = async () => {
      if (!showDone) { doneBox.replaceChildren(h("button", { type: "button", class: "linkbtn", onclick: () => { showDone = true; drawDone(); } }, t("Tunjuk tempahan yang sudah selesai"))); return; }
      doneBox.replaceChildren(h("h3", { class: "stf-h3" }, t("Selesai baru-baru ini")), loadingLine());
      try { done ||= (await api.adminPayments("")).payments.filter((p) => p.status === "paid" && p.delivered && PROOF_KINDS.includes(p.kind)); }
      catch (e) { if (isSignedOut(e)) return signIn(); doneBox.replaceChildren(errorLine(t("Tidak dapat memuatkan."), drawDone)); return; }
      const mine = done.filter((p) => product === "all" || p.kind === product).slice(0, 20);
      doneBox.replaceChildren(h("h3", { class: "stf-h3" }, t("Selesai baru-baru ini")),
        ...(mine.length ? mine.map((p) => orderCard(fromPayment(p), { api, signIn, reload })) : [h("p", { class: "muted" }, t("Belum ada tempahan yang selesai."))]));
    };
    drawDone();

    el.replaceChildren(
      h("div", { class: "stf-tab-head" }, h("h2", { class: "sec" }, t("Kerja tertunggak")),
        h("span", { class: "muted" }, t("{n} tempahan berbayar belum siap · janji {pdf} hari bekerja (PDF, video), {print} (kad bercetak)", { n: c.total, pdf: `${d.promise.pdf.min}–${d.promise.pdf.max}`, print: `${d.promise.print.min}–${d.promise.print.max}` }))),
      h("div", { class: "stf-work-grid" },
        counter(c.overdue, t("Lewat"), "overdue", () => { state = "overdue"; product = "all"; draw(); }),
        counter(c.soon, t("Hampir tiba masa"), "soon", () => { state = "soon"; product = "all"; draw(); }),
        counter(c.toSend, t("Draf untuk dihantar"), "", () => { state = "send"; draw(); }),
        counter(c.withCustomer, t("Menunggu jawapan pelanggan"), "", () => { state = "customer"; draw(); }),
        counter(c.toDeliver, t("Sedia untuk dihantar atau dipos"), "", () => { state = "deliver"; draw(); })),
      chips([{ key: "all", label: t("Semua"), n: c.total }, { key: "pdf", label: t("PDF"), n: c.byKind.pdf }, { key: "video", label: t("Video gerak"), n: c.byKind.video },
        { key: "print", label: t("Kad bercetak"), n: c.byKind.print }, { key: "digital", label: t("Kad laman web"), n: c.websites }], product, (k) => { product = k; draw(); }, t("Produk")),
      product === "digital" ? null : chips([{ key: "all", label: t("Semua peringkat") }, { key: "overdue", label: t("Lewat"), n: n("overdue") }, { key: "soon", label: t("Hampir tiba masa"), n: n("soon") },
        { key: "send", label: t("Draf belum dihantar"), n: n("send") }, { key: "customer", label: t("Menunggu pelanggan"), n: n("customer") }, { key: "deliver", label: t("Sedia dihantar"), n: n("deliver") }], state, (k) => { state = k; draw(); }, t("Peringkat")),
      listEl, siteEl, doneBox, otherWork(d));
  }

  function counter(value, label, tone, onclick) {
    return h("button", { type: "button", class: `stf-job${value ? " due" : ""}${value && tone ? " " + tone : ""}`, onclick }, h("strong", {}, String(value)), h("span", {}, label));
  }

  // ---------- the rest that needs a look
  function otherWork(d) {
    const o = d.other;
    const reqN = o.requests.new + o.requests.talking;
    const section = (title, n, ...kids) => h("section", { class: "stf-panel" }, h("div", { class: "stf-chart-head" }, h("b", {}, title, n ? h("span", { class: "stf-n" }, String(n)) : null)), ...kids);
    const line = (main, sub, right, href) => h("div", { class: "stf-line" }, h("span", { class: "stf-line-t" }, h("b", {}, main), sub ? h("small", {}, sub) : null), right, href ? h("a", { class: "btn light slim", href }, t("Buka kad")) : null);
    const none = (text) => h("p", { class: "muted" }, text);
    const STATUS = { failed: t("Gagal"), cancelled: t("Dibatalkan"), pending: t("Tidak diselesaikan") };
    return h("div", { class: "stf-other" },
      h("h2", { class: "sec" }, t("Kerja lain")),
      section(t("Permintaan Reka Khas"), reqN,
        reqN ? h("p", {}, t("{a} baharu, {b} sedang berbincang", { a: o.requests.new, b: o.requests.talking }), o.requests.oldest ? h("span", { class: "muted" }, ` · ${t("paling lama {when}", { when: ago(o.requests.oldest, d.now) })}`) : null) : none(t("Tiada permintaan menunggu.")),
        h("div", { class: "cd-pv-acts" }, h("button", { type: "button", class: "btn light slim", onclick: () => gotoTab("permintaan") }, t("Buka permintaan")))),
      section(t("Bayaran tidak berjaya (7 hari)"), o.payments.length,
        h("p", { class: "muted" }, t("Pelanggan cuba membayar tetapi tidak selesai, dan belum membayar selepas itu.")),
        ...(o.payments.length ? o.payments.map((p) => line(p.names || p.slug, `${productName(p.kind)}${p.tier ? " " + tierName(p.tier) : ""} · ${RM(p.amountSen)} · ${p.email} · ${ago(p.createdAt, d.now)}`,
          h("span", { class: `stf-due${p.status === "failed" ? " overdue" : ""}` }, STATUS[p.status] || p.status), `/app/cards/${encodeURIComponent(p.cardId)}`)) : [none(t("Tiada bayaran yang gagal."))])),
      section(t("Binaan kad gagal"), o.builds.length,
        ...(o.builds.length ? o.builds.map((b) => line(b.names || b.slug, `${b.kind === "publish" ? (b.refresh ? t("Kemas kini kad terbit") : t("Terbit")) : t("Pratonton")} · ${t("{n} percubaan", { n: b.attempts })} · ${ago(b.at, d.now)}${b.error ? " · " + b.error : ""}`,
          null, `/app/cards/${encodeURIComponent(b.cardId)}`)) : [none(t("Tiada binaan yang gagal."))])),
      section(t("Akan dipadam dalam 7 hari"), o.removals.length,
        ...(o.removals.length ? o.removals.map((r) => line(r.names || r.slug, `${productName(r.product)} · ${r.email} · ${r.reason === "idle" ? t("draf tidak disentuh 90 hari") : t("60 hari selepas majlis")}${r.reason === "event" ? " · " + (r.noticeSent ? t("e-mel peringatan dihantar") : t("e-mel peringatan belum dihantar")) : ""}`,
          h("span", { class: "stf-due soon" }, fmtDate(r.at)), `/app/cards/${encodeURIComponent(r.cardId)}`)) : [none(t("Tiada kad akan dipadam minggu ini."))])),
      liveSection(d.live));
  }

  // live cards on an older engine: one button rebuilds them (POST /api/admin/live/refresh)
  function liveSection(s) {
    const lines = [h("span", {}, t("Kad terbit: {n}", { n: s.live }))];
    if (!s.engine) lines.push(h("span", { class: "muted" }, t("Belum ada pelayan binaan yang melapor, jadi versi terkini belum diketahui.")));
    else {
      lines.push(h("span", {}, s.outdated ? t("{n} dibina dengan versi lama dan boleh dikemas kini.", { n: s.outdated }) : t("Semua kad terbit menggunakan versi terkini.")));
      if (s.editedSinceLive) lines.push(h("span", { class: "muted" }, t("{n} ada ubahan yang belum diterbitkan; ia dilangkau dan mendapat versi baharu apabila pelanggan menerbitkannya.", { n: s.editedSinceLive })));
      if (s.pending) lines.push(h("span", { class: "muted" }, t("{n} sedang menunggu atau dibina.", { n: s.pending })));
    }
    const go = h("button", { class: "btn light slim", type: "button", disabled: !s.engine || !s.outdated, onclick: async () => {
      if (!(await confirmDialog({ title: t("Kemas kini {n} kad?", { n: s.outdated }), text: t("Setiap kad dibina semula seperti yang sedia diterbitkan, tanpa mengubah kandungannya. Pelanggan tidak perlu berbuat apa-apa dan kad tidak terhenti."), confirmLabel: t("Kemas kini") }))) return;
      go.disabled = true;
      try { const r = await api.adminRefreshLive(); toast(t("{n} kad dimasukkan dalam giliran", { n: r.queued }), "check"); } catch (e) { if (isSignedOut(e)) return signIn(); toast(t("Tidak dapat mengemas kini."), "alert"); }
      reload();
    } }, icon("check"), t("Kemas kini kad terbit"));
    return h("section", { class: "stf-panel" }, h("div", { class: "stf-chart-head" }, h("b", {}, t("Kad terbit versi lama"), s.outdated ? h("span", { class: "stf-n" }, String(s.outdated)) : null)),
      h("div", { class: "stf-live" }, h("div", { class: "stf-live-text" }, ...lines), go));
  }

  return { el, load, filter(k) { if (k) { state = k; product = "all"; } if (data) draw(); } };
}
