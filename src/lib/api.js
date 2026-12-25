// The browser's client for the Warkah Kad API (api/: a Worker with D1 and R2).
//
// It talks to the API on its own origin: the API refuses cross-origin writes and its session cookie is same-origin. In production the site is
// served by the same Worker; in development Vite proxies /api to it (see vite.config.js).
//
//   sign-in   email code (/api/auth/otp/*)
//   builder   /api/catalogue, /api/cards/...
//
// `base` and `fetch` are injectable so the client can be tested against the real API without a browser.

const enc = encodeURIComponent;

/**
 * @param {object} [options]
 * @param {string} [options.base] origin prefix for every request; "" (the default) means the page's own origin
 * @param {typeof fetch} [options.fetch]
 */
export function createApi({ base = "", fetch: fetchImpl } = {}) {
  const send = fetchImpl || ((...args) => fetch(...args));
  let user = null;
  let catalogue = null; // the builder's catalogue, once fetched

  /** JSON in, JSON out. Failures throw an Error carrying `.status` and `.code`; `.body` holds the answer (e.g. the current card on a 409 stale). */
  async function api(path, { method = "GET", json, form, fresh = false } = {}) {
    const init = { method, credentials: "same-origin", headers: {} };
    if (fresh) init.cache = "no-store"; // skip the browser's short cache: the customer must see their own changes
    if (json !== undefined) { init.headers["Content-Type"] = "application/json"; init.body = JSON.stringify(json); }
    if (form) init.body = form; // the browser sets the multipart boundary itself
    const res = await send(`${base}${path}`, init);
    const body = (res.headers.get("content-type") || "").includes("application/json") ? await res.json().catch(() => null) : null;
    if (!res.ok) throw Object.assign(new Error(body?.error || `http_${res.status}`), { status: res.status, code: body?.error || `http_${res.status}`, body });
    // A static host answering an unknown path with index.html is "no API here", not data.
    if (body === null) throw Object.assign(new Error("not_json"), { status: res.status, code: "not_json" });
    return body;
  }

  return {
    /* ----- sign-in: a code sent by email ----- */
    emailCode: {
      request: (email) => api("/api/auth/otp/request", { method: "POST", json: { email } }),
      async verify(email, code, authenticator) {
        user = (await api("/api/auth/otp/verify", { method: "POST", json: { email, code, authenticator } })).user;
        return user;
      }
    },
    /* ----- sign-in: Continue with Google (the Worker runs it: /api/auth/google/*) ----- */
    google: {
      /** Whether the button can be offered: hidden until the Google client is configured on the Worker. */
      available: () => api("/api/auth/options").then((r) => r.google === true, () => false),
      /** Leaves the site for Google; Google brings the browser back to `next`, signed in (or with ?google=<reason>). */
      start(next = location.pathname + location.search) { location.assign(`/api/auth/google/start?next=${encodeURIComponent(next)}`); }
    },
    async whenAuth() {
      try { user = (await api("/api/auth/me")).user; } catch (err) {
        if (err.status !== 401 && err.code !== "not_json") throw err;
        user = null;
      }
      return user;
    },
    get user() { return user; },
    endSession: (id) => api(`/api/auth/sessions/${enc(id)}`, { method: "DELETE" }),
    security() { return api("/api/auth/security"); },
    async signOutAll() {
      await api("/api/auth/logout-all", { method: "POST", json: {} });
      user = null;
    },
    async signOut() {
      await api("/api/auth/logout", { method: "POST", json: {} }).catch(() => {});
      user = null;
    },

    /* ----- the builder: the catalogue and the customer's cards ----- */
    /** Themes, palettes, models, features, tiers, form steps, upload rules and samples. The same for everyone, so it is fetched once per page. */
    // the kit version in the URL, so a released kit never reads an hour-old cached catalogue
    loadCatalogue() { return (catalogue ||= api(`/api/catalogue?kit=${typeof __KIT_VERSION__ === "string" ? __KIT_VERSION__ : ""}`).catch((e) => { catalogue = null; throw e; })); },
    listCards: async () => (await api("/api/cards")).cards,
    deleteCard: (id) => api(`/api/cards/${enc(id)}`, { method: "DELETE" }),
    createCard: (body = {}) => api("/api/cards", { method: "POST", json: body }),
    getCard: (id) => api(`/api/cards/${enc(id)}`, { fresh: true }),
    /** Autosave: a merge patch on the draft, checked against the version the browser last saw. A 409 error carries the current card in .body. */
    saveCard: (id, baseVersion, patch) => api(`/api/cards/${enc(id)}`, { method: "PATCH", json: { baseVersion, patch } }),
    checkCardSlug: (id, value) => api(`/api/cards/${enc(id)}/slug?value=${enc(value)}`),
    setCardSlug: (id, slug) => api(`/api/cards/${enc(id)}/slug`, { method: "PUT", json: { slug } }),
    getCardPreview: (id) => api(`/api/cards/${enc(id)}/preview`, { fresh: true }),
    startCardPreview: (id) => api(`/api/cards/${enc(id)}/preview`, { method: "POST", json: {} }),
    getCardPublish: (id) => api(`/api/cards/${enc(id)}/publish`, { fresh: true }),
    publishCard: (id) => api(`/api/cards/${enc(id)}/publish`, { method: "POST", json: {} }),
    unpublishCard: (id) => api(`/api/cards/${enc(id)}/unpublish`, { method: "POST", json: {} }),
    /* ----- what guests sent from the published card (the owner only) ----- */
    getGuests: (id) => api(`/api/cards/${enc(id)}/guests`, { fresh: true }),
    deleteGuest: (id, kind, entry) => api(`/api/cards/${enc(id)}/guests/${kind}/${enc(entry)}`, { method: "DELETE" }),
    deleteWish: (id, wishId) => api(`/api/cards/${enc(id)}/wishes/${enc(wishId)}`, { method: "DELETE" }),
    /** kind: cover | portrait | gallery | gift | qr | music; slot: groom / bride for portraits, g1.. for gift photos. */
    uploadCardAsset(id, kind, file, slot) {
      const form = new FormData();
      form.set("kind", kind);
      if (slot) form.set("slot", slot);
      form.set("file", file, file.name || "upload");
      return api(`/api/cards/${enc(id)}/assets`, { method: "POST", form });
    },
    deleteCardAsset: (id, assetId) => api(`/api/cards/${enc(id)}/assets/${enc(assetId)}`, { method: "DELETE" }),
    /* ----- Reka Khas: ask the team to design a theme ----- */
    listRequests: async () => (await api("/api/requests", { fresh: true })).requests,

    /* ----- staff (admin accounts only) ----- */
    adminRequests: (status = "") => api(`/api/admin/requests?status=${enc(status)}`, { fresh: true }),
    adminPatchRequest: (id, body) => api(`/api/admin/requests/${enc(id)}`, { method: "PATCH", json: body }),
    adminCards: (q = "") => api(`/api/admin/cards?q=${enc(q)}`, { fresh: true }),
    adminLive: () => api("/api/admin/live", { fresh: true }),
    adminStats: (days = 30) => api(`/api/admin/stats?days=${enc(days)}`, { fresh: true }),
    adminWork: () => api("/api/admin/work", { fresh: true }),
    adminLeads: (query = "") => api(`/api/admin/leads${query}`, { fresh: true }),
    adminLeadContact: (uid) => api(`/api/admin/leads/${enc(uid)}/contact`, { method: "POST" }),
    /** The leads spreadsheet (full emails): a POST that needs a recent second factor, answered as a file. */
    async adminLeadsCsv(filter = "hot") {
      const res = await send(`${base}/api/admin/leads/export?filter=${enc(filter)}`, { method: "POST", credentials: "same-origin", cache: "no-store" });
      if (!res.ok) { const e = new Error(`export ${res.status}`); e.status = res.status; e.body = await res.json().catch(() => null); throw e; }
      return res.blob();
    },
    adminRefreshLive: () => api("/api/admin/live/refresh", { method: "POST", json: {} }),
    adminSetCard: (id, body) => api(`/api/admin/cards/${enc(id)}`, { method: "PATCH", json: body }),
    /** Where the editor shows one of the customer's own uploads (private to them). */
    // online payment (CHIP): the card's payments and prices, a checkout (answers with CHIP's payment page), one payment, a delivered PDF
    cardPayments: (id) => api(`/api/cards/${enc(id)}/payments`, { fresh: true }),
    checkout: (id, body) => api(`/api/cards/${enc(id)}/checkout`, { method: "POST", json: body }),
    getPayment: (id, pid) => api(`/api/cards/${enc(id)}/payments/${enc(pid)}`, { fresh: true }),
    paymentPdfUrl: (id, pid) => `${base}/api/cards/${enc(id)}/payments/${enc(pid)}/pdf`,
    paymentVideoUrl: (id, pid) => `${base}/api/cards/${enc(id)}/payments/${enc(pid)}/video`,
    orderDetails: (id) => api(`/api/admin/payments/${enc(id)}/details`, { method: "POST" }),
    requestContact: (id) => api(`/api/admin/requests/${enc(id)}/contact`, { method: "POST" }),
    adminPayments: (query = "") => api(`/api/admin/payments${query}`, { fresh: true }),
    adminProof: (pid, action, round) => api(`/api/admin/payments/${enc(pid)}/proof`, { method: "POST", json: { action, round } }),
    adminMarkPosted: (pid, tracking) => api(`/api/admin/payments/${enc(pid)}/posted`, { method: "POST", json: { tracking } }),
    async adminUploadPdf(pid, file) {
      const res = await send(`${base}/api/admin/payments/${enc(pid)}/pdf`, { method: "PUT", body: file, headers: { "Content-Type": "application/pdf" }, credentials: "same-origin" });
      if (!res.ok) { const e = new Error(`upload ${res.status}`); e.status = res.status; e.body = await res.json().catch(() => null); throw e; }
      return res.json();
    },
    async adminUploadVideo(pid, file) {
      const res = await send(`${base}/api/admin/payments/${enc(pid)}/video`, { method: "PUT", body: file, headers: { "Content-Type": "video/mp4" }, credentials: "same-origin" });
      if (!res.ok) { const e = new Error(`upload ${res.status}`); e.status = res.status; e.body = await res.json().catch(() => null); throw e; }
      return res.json();
    },
    cardFileUrl: (id, path) => `${base}/api/cards/${enc(id)}/files/${path.split("/").map(enc).join("/")}`
  };
}

let shared = null;
/** The one client the pages share. */
export const getApi = () => (shared ||= createApi());
