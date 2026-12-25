import { printSummary, orderProgress } from "../lib/pay-panel.js";
import { confirmDialog } from "../lib/confirm.js";
import { h, icon, toast } from "../lib/dom.js";
import { isSignedOut } from "../lib/session.js";
import { t } from "../lib/i18n.js";
import { installAdminButton } from "../lib/pwa.js";

// Staff tool at /app/admin: find the customer who wrote to us on WhatsApp, set the tier they chose and mark their card paid so they can publish.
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

  // live card updates: how many published cards were built by an older engine, and one button to rebuild them
  const liveBox = h("div", { class: "stf-live", role: "status" });
  async function drawLive() {
    let s;
    try { s = await api.adminLive(); } catch (e) { if (isSignedOut(e)) return signIn(); liveBox.replaceChildren(h("p", { class: "muted" }, t("Tidak dapat memuatkan status kad terbit."))); return; }
    const lines = [h("strong", {}, t("Kad terbit: {n}", { n: s.live }))];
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
      drawLive();
    } }, icon("check"), t("Kemas kini kad terbit"));
    liveBox.replaceChildren(h("div", { class: "stf-live-text" }, ...lines), go);
  }
  // Reka Khas requests: who asked, how to reach them, where it stands, and a private note
  const REQ = { new: "Baharu", talking: "Sedang berbincang", accepted: "Diterima", declined: "Tidak diteruskan", done: "Siap" };
  const reqBox = h("div", { class: "stf-reqs" });
  async function drawRequests() {
    let r;
    try { r = await api.adminRequests(); } catch (e) { if (isSignedOut(e)) return signIn(); reqBox.replaceChildren(h("p", { class: "muted" }, t("Tidak dapat memuatkan permintaan Reka Khas."))); return; }
    const waiting = r.requests.filter((x) => x.status === "new" || x.status === "talking").length;
    reqBox.replaceChildren(h("h2", { class: "sec" }, t("Permintaan Reka Khas"), waiting ? h("span", { class: "stf-n" }, String(waiting)) : null),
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
  // Staff send the PDF (or the draft video) and record requests and approval from WhatsApp before dispatch.
  const pdfBox = h("section", { class: "stf-reqs" });
  const videoBox = h("section", { class: "stf-reqs" });
  const printBox = h("section", { class: "stf-reqs" });
  function proofActions(x, redraw) {
    if (!x.revealed) return h("button", { class: "btn light slim", type: "button", onclick: async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      try {
        const details = await api.orderDetails(x.id);
        const d = details.delivery;
        button.replaceWith(h("div", {},
          d ? h("p", {}, [d.name, d.phone, d.address, d.postcode, d.city, d.state].filter(Boolean).join(", ")) : null,
          proofActions({ ...x, ...details, revealed: true }, redraw)));
      } catch (e) { if (isSignedOut(e)) return signIn(); button.disabled = false; toast(t("Tidak dapat memuatkan butiran."), "alert"); }
    } }, t("Lihat butiran tempahan"));
    const number = (x.proof?.whatsapp || x.delivery?.phone || "").replace(/\D/g, "").replace(/^0/, "60");
    const err = h("p", { role: "alert", class: "err" });
    const action = (key, label) => h("button", { class: "btn light slim", type: "button", onclick: async (event) => {
      if (!window.confirm(label + "?")) return;
      const button = event.currentTarget;
      button.disabled = true;
      try { await api.adminProof(x.id, key, x.amendments); await redraw(); }
      catch (e) {
        if (isSignedOut(e)) return signIn();
        button.disabled = false;
        err.textContent = t("Tidak dapat menyimpan. Muat semula untuk menyemak status tempahan.");
      }
    } }, label);
    return h("div", { class: "proof-actions" },
      x.proof ? h("details", {}, h("summary", {}, t("Lihat butiran asal")), printSummary(x.proof)) : null,
      // the film generator (warkah-engine skill warkah-motion-film) renders a customer's video from exactly these details: film.py --order order.json
      x.kind === "video" && x.proof ? h("button", { type: "button", class: "btn light slim", onclick: async () => {
        try { await navigator.clipboard.writeText(JSON.stringify(x.proof, null, 1)); toast(t("Butiran disalin. Simpan sebagai order.json untuk film.py."), "check"); }
        catch { toast(t("Tidak dapat menyalin."), "alert"); }
      } }, icon("copy"), t("Salin butiran untuk video")) : null,
      h("p", {}, t("Pindaan {n}/3", { n: x.amendments }), " · ",
        x.proofState === "approved" ? t("Disahkan") : x.proofState === "sent" ? t("Menunggu jawapan") : x.kind === "video" ? t("Sediakan draf video") : t("Sediakan PDF")),
      h("div", { class: "cd-pv-acts" },
        number ? h("a", { class: "btn light slim", target: "_blank", rel: "noopener noreferrer", href: `https://wa.me/${number}` }, icon("whatsapp"), t("Hubungi pelanggan melalui WhatsApp"), " · ", number) : null,
        x.proofState === "preparing" ? action("sent", x.kind === "video" ? t("Rekod draf video dihantar melalui WhatsApp") : t("Rekod PDF dihantar melalui WhatsApp")) : null,
        x.proofState === "sent" && x.amendments < 3 ? action("amend", t("Rekod permintaan pindaan")) : null,
        x.proofState === "sent" ? action("approve", x.kind === "print" ? t("Pelanggan sahkan untuk cetakan") : x.kind === "video" ? t("Pelanggan sahkan video") : t("Pelanggan sahkan PDF")) : null), err);
  }
  async function drawPrints() {
    let list = [];
    try { list = (await api.adminPayments("?kind=print")).payments.filter((x) => x.status === "paid"); } catch (e) { if (isSignedOut(e)) return signIn(); printBox.replaceChildren(); return; }
    const open = list.filter((x) => !x.delivered);
    printBox.replaceChildren(h("h3", {}, t("Tempahan kad fizikal"), " ", h("span", { class: "badge" }, String(open.length))),
      ...(list.length ? list.slice(0, 30).map((x) => {
        const track = h("input", { type: "text", value: x.tracking || "", placeholder: t("No. penjejakan (pilihan)"), maxlength: 60, "aria-label": t("No. penjejakan") });
        const err = h("span", { class: "err", role: "alert" });
        const posted = async () => {
          err.textContent = "";
          try { await api.adminMarkPosted(x.id, track.value.trim()); toast(t("Ditanda sudah dipos"), "check"); drawPrints(); }
          catch (e) { if (isSignedOut(e)) return signIn(); err.textContent = t("Tidak dapat menyimpan. Cuba lagi."); }
        };
        return h("div", { class: "stf-req" },
          h("p", {}, h("b", {}, x.names || x.slug), ` · ${x.quantity} × ${x.size} · RM${x.amountRM}${x.test ? " · " + t("ujian") : ""}`),
          h("p", { class: "muted" }, `${x.email} · ${t("dibayar")} ${new Date(x.paidAt).toLocaleString("ms-MY")}`),
          orderProgress(x), proofActions(x, drawPrints),
          x.proofState !== "approved" ? null : h("div", { class: "cd-pv-acts" },
            x.delivered ? h("span", { class: "badge live" }, t("Sudah dipos")) : null,
            track, h("button", { type: "button", class: `btn ${x.delivered ? "light" : "primary"} slim`, onclick: posted }, x.delivered ? t("Kemas kini") : t("Tanda sudah dipos")), err));
      }) : [h("p", { class: "muted" }, t("Belum ada tempahan kad fizikal."))]));
  }
  async function drawPdfs() {
    let list = [];
    try { list = (await api.adminPayments("?kind=pdf")).payments.filter((x) => x.status === "paid"); } catch (e) { if (isSignedOut(e)) return signIn(); pdfBox.replaceChildren(); return; }
    const open = list.filter((x) => !x.delivered);
    pdfBox.replaceChildren(h("h3", {}, t("Tempahan PDF"), " ", h("span", { class: "badge" }, String(open.length))),
      ...(list.length ? list.slice(0, 30).map((x) => {
        const file = h("input", { type: "file", accept: "application/pdf", hidden: true });
        const err = h("span", { class: "err", role: "alert" });
        file.addEventListener("change", async () => {
          const f = file.files?.[0]; if (!f) return;
          err.textContent = "";
          try { await api.adminUploadPdf(x.id, f); toast(t("PDF dihantar kepada pelanggan"), "check"); drawPdfs(); }
          catch (e) { err.textContent = e?.body?.error === "not_pdf" ? t("Fail ini bukan PDF.") : e?.body?.error === "too_large" ? t("Fail terlalu besar (had 30 MB).") : t("Tidak dapat memuat naik. Cuba lagi."); }
        });
        return h("div", { class: "stf-req" },
          h("p", {}, h("b", {}, x.names || x.slug), ` · PDF ${x.size} · RM${x.amountRM} · /${x.slug}`),
          h("p", { class: "muted" }, `${x.email} · ${t("dibayar")} ${new Date(x.paidAt).toLocaleString("ms-MY")}${x.test ? " · " + t("ujian") : ""}`),
          orderProgress(x), proofActions(x, drawPdfs),
          x.hasProof && x.proofState !== "approved" ? null : h("div", { class: "cd-pv-acts" },
            x.delivered ? h("span", { class: "badge live" }, t("Sudah dihantar")) : null,
            h("button", { type: "button", class: `btn ${x.delivered ? "light" : "primary"} slim`, onclick: () => file.click() }, x.hasPdf ? t("Ganti PDF") : t("Muat naik PDF")), file, err));
      }) : [h("p", { class: "muted" }, t("Belum ada tempahan PDF."))]));
  }
  // The motion video: the draft goes out on WhatsApp (up to 3 rounds), then the approved MP4 is uploaded and the customer downloads it.
  async function drawVideos() {
    let list = [];
    try { list = (await api.adminPayments("?kind=video")).payments.filter((x) => x.status === "paid"); } catch (e) { if (isSignedOut(e)) return signIn(); videoBox.replaceChildren(); return; }
    const open = list.filter((x) => !x.delivered);
    videoBox.replaceChildren(h("h3", {}, t("Tempahan video gerak"), " ", h("span", { class: "badge" }, String(open.length))),
      ...(list.length ? list.slice(0, 30).map((x) => {
        const file = h("input", { type: "file", accept: "video/mp4", hidden: true });
        const err = h("span", { class: "err", role: "alert" });
        const pick = h("button", { type: "button", class: `btn ${x.delivered ? "light" : "primary"} slim`, onclick: () => file.click() }, x.hasVideo ? t("Ganti video") : t("Muat naik video"));
        file.addEventListener("change", async () => {
          const f = file.files?.[0]; if (!f) return;
          err.textContent = "";
          pick.disabled = true; pick.textContent = t("Memuat naik…");
          try { await api.adminUploadVideo(x.id, f); toast(t("Video dihantar kepada pelanggan"), "check"); drawVideos(); }
          catch (e) {
            if (isSignedOut(e)) return signIn();
            pick.disabled = false; pick.textContent = x.hasVideo ? t("Ganti video") : t("Muat naik video");
            err.textContent = e?.body?.error === "not_mp4" ? t("Fail ini bukan MP4.") : e?.body?.error === "too_large" ? t("Fail terlalu besar (had 95 MB).") : e?.body?.error === "approval_required" ? t("Pelanggan belum mengesahkan draf.") : t("Tidak dapat memuat naik. Cuba lagi.");
          }
        });
        return h("div", { class: "stf-req" },
          h("p", {}, h("b", {}, x.names || x.slug), ` · ${t("Video gerak")} · RM${x.amountRM} · /${x.slug}`),
          h("p", { class: "muted" }, `${x.email} · ${t("dibayar")} ${new Date(x.paidAt).toLocaleString("ms-MY")}${x.test ? " · " + t("ujian") : ""}`),
          proofActions(x, drawVideos),
          x.proofState !== "approved" ? null : h("div", { class: "cd-pv-acts" },
            x.delivered ? h("span", { class: "badge live" }, t("Sudah dihantar")) : null, pick, file, err));
      }) : [h("p", { class: "muted" }, t("Belum ada tempahan video gerak."))]));
  }

  // ----- Ringkasan: the last 30 days (Malaysian days), and the work waiting. Counts only; no customer details. (api/src/lib/admin-stats.ts)
  const dashBox = h("section", { class: "stf-dash", "aria-label": t("Ringkasan") });
  const RM = (sen) => "RM" + (sen / 100).toLocaleString("ms-MY", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const shortDay = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("ms-MY", { day: "numeric", month: "short" });
  function bars(values, label, fmt = String) {
    const max = Math.max(1, ...values), w = 100 / values.length;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 100 40"); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("class", "stf-bars");
    svg.setAttribute("role", "img"); svg.setAttribute("aria-label", label);
    values.forEach((v, i) => {
      const r = document.createElementNS(svg.namespaceURI, "rect");
      const bh = v ? Math.max(1.2, (v / max) * 38) : 0.6;
      Object.entries({ x: i * w + w * 0.15, y: 40 - bh, width: w * 0.7, height: bh, rx: 0.6 }).forEach(([k, val]) => r.setAttribute(k, val));
      if (!v) r.setAttribute("class", "zero");
      const tip = document.createElementNS(svg.namespaceURI, "title"); tip.textContent = `${shortDay(stats.days[i])}: ${fmt(v)}`; r.append(tip);
      svg.append(r);
    });
    return svg;
  }
  let stats = null;
  const tile = (value, label, sub = "") => h("div", { class: "stf-kpi" }, h("strong", {}, /^\d+$/.test(value) ? Number(value).toLocaleString("en-MY") : value), h("span", {}, label), sub ? h("small", {}, sub) : null);
  const goTo = (box) => () => box.scrollIntoView({ behavior: "smooth", block: "start" });
  async function drawDash() {
    try { stats = await api.adminStats(); } catch (e) { if (isSignedOut(e)) return signIn(); dashBox.replaceChildren(h("p", { class: "muted" }, t("Tidak dapat memuatkan ringkasan."))); return; }
    const s = stats, q = s.queue, f = s.funnel;
    const work = [
      [q.draftToSend, t("Draf PDF/cetak/video untuk dihantar"), printBox],
      [q.withCustomer, t("Draf sedang disemak pelanggan"), printBox],
      [q.pdfToUpload, t("PDF untuk dimuat naik"), pdfBox],
      [q.printToPost, t("Kad cetak untuk dipos"), printBox],
      [q.videoToUpload ?? 0, t("Video untuk dimuat naik"), videoBox],
      [q.requests, t("Permintaan Reka Khas baharu"), reqBox],
      [q.paidNotLive, t("Kad dibayar, belum diterbitkan"), null]
    ];
    const pct = (a, b) => (b ? Math.round((a / b) * 100) + "%" : "–");
    dashBox.replaceChildren(
      h("div", { class: "stf-dash-head" }, h("h2", { class: "sec" }, t("Ringkasan")), h("span", { class: "muted" }, t("{from} – {to} · 30 hari", { from: shortDay(s.from), to: shortDay(s.to) }))),
      h("div", { class: "stf-kpis" },
        tile(RM(s.totals.todaySen), t("Jualan hari ini")),
        tile(RM(s.totals.windowSen), t("Jualan 30 hari"), t("{n} pesanan", { n: s.series.orders.reduce((a, b) => a + b, 0) })),
        tile(String(s.totals.signups), t("Pendaftaran baharu"), t("{n} semua", { n: s.totals.users })),
        tile(String(s.totals.created), t("Kad dicipta")),
        tile(String(s.totals.published), t("Kad diterbitkan"), t("{n} sedang live", { n: s.totals.live })),
        tile(String(s.guests.rsvps), t("RSVP tetamu"), t("{n} ucapan", { n: s.guests.wishes }))),
      h("div", { class: "stf-chart" }, h("div", { class: "stf-chart-head" }, h("b", {}, t("Jualan sehari")), h("span", { class: "muted" }, t("Kad {a} · PDF {b} · Cetak {c} · Video {d}", { a: RM(s.sales.card.sen), b: RM(s.sales.pdf.sen), c: RM(s.sales.print.sen), d: RM(s.sales.video?.sen ?? 0) }))),
        bars(s.series.revenueSen, t("Jualan sehari, 30 hari"), RM),
        h("div", { class: "stf-chart-head" }, h("b", {}, t("Kad baharu sehari"))), bars(s.series.cards, t("Kad baharu sehari, 30 hari"))),
      h("div", { class: "stf-funnel" }, h("b", {}, t("Daripada kad yang dicipta dalam 30 hari")),
        ...[["digital", t("Kad laman web")], ["pdf", t("PDF")], ["print", t("Kad cetak")], ["video", t("Video gerak")]].filter(([k]) => f[k]).map(([k, label]) => h("div", { class: "stf-fn-row" },
          h("span", {}, label),
          h("span", {}, t("{n} dicipta", { n: f[k].created })),
          h("span", {}, t("{n} dibayar ({p})", { n: f[k].paid, p: pct(f[k].paid, f[k].created) })),
          k === "digital" ? h("span", {}, t("{n} diterbitkan ({p})", { n: f[k].live, p: pct(f[k].live, f[k].created) })) : h("span", {})))),
      h("div", { class: "stf-work" }, h("b", {}, t("Kerja menunggu")),
        h("div", { class: "stf-work-grid" }, ...work.map(([n, label, box]) => box
          ? h("button", { type: "button", class: `stf-job${n ? " due" : ""}`, onclick: goTo(box) }, h("strong", {}, String(n)), h("span", {}, label))
          : h("div", { class: `stf-job${n ? " due" : ""}` }, h("strong", {}, String(n)), h("span", {}, label))))));
  }
  show(wide(page(header(t("Admin"), back, installAdminButton()),
    h("div", { class: "stf" },
      dashBox, liveBox, printBox, pdfBox, videoBox, reqBox,
      h("p", { class: "stf-lead" }, t("Kad yang dibayar melalui CHIP aktif dengan sendirinya. Untuk bayaran di luar talian, cari pelanggan di sini dan tandakan kadnya sudah dibayar.")),
      h("div", { class: "stf-search" }, icon("search"), query, clear), count, results))));
  search();
  drawDash();
  drawLive();
  drawRequests();
  drawPdfs();
  drawPrints();
  drawVideos();
  requestAnimationFrame(() => query.focus());
}
