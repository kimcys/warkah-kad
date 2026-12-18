// Warkah Kad · the couple's app. The Worker adds this script to every live card's Papan RSVP (/<slug>/admin/, api/src/lib/card-app.ts).
// It adds what the board needs to work as an app on a phone, and changes nothing else on the board:
//   - the service worker (sw.js beside the board), so the app opens with the last data it loaded when there is no connection
//   - "Pasang di telefon": the install button where the browser offers one (Android, Chrome), the Add to Home Screen steps on iPhone
//   - sign-in inside the installed app (an installed app on iPhone does not share Safari's sign-in)
//   - the end of the app: 30 days after the event the installed app says so; the lists stay in Kad saya
const $ = (s) => document.querySelector(s);
const en = document.documentElement.lang === "en";
const T = {
  install: ["Pasang Papan RSVP di telefon", "Put your RSVP board on your phone"],
  installText: ["Buka RSVP dan ucapan tetamu terus dari skrin utama telefon, seperti aplikasi. Tiada muat turun dari App Store atau Play Store.",
    "Open your guests' RSVPs and wishes straight from your phone's home screen, like an app. Nothing to download from the App Store or Play Store."],
  installBtn: ["Pasang aplikasi", "Install the app"],
  how: ["Cara pasang", "How to add it"],
  later: ["Tutup", "Close"],
  ios: [["Tekan butang Kongsi (petak dengan anak panah ke atas) di bawah atau atas skrin.", "Pilih “Tambah ke Skrin Utama” (Add to Home Screen).", "Tekan “Tambah” (Add). Ikon mohor Warkah akan muncul di skrin utama."],
    ["Tap the Share button (the square with an arrow) at the bottom or top of the screen.", "Choose “Add to Home Screen”.", "Tap “Add”. The Warkah seal appears on your home screen."]],
  android: [["Tekan menu pelayar (⋮) di penjuru atas.", "Pilih “Pasang aplikasi” atau “Tambah ke skrin utama”."],
    ["Tap the browser menu (⋮) in the top corner.", "Choose “Install app” or “Add to Home screen”."]],
  offline: ["Luar talian · ini data terakhir yang dimuatkan", "Offline · showing the last data loaded"],
  email: ["E-mel", "Email"], sendCode: ["Hantar kod", "Send code"], code: ["Kod 6 digit dari e-mel", "6-digit code from your email"],
  signIn: ["Log masuk", "Sign in"], auth: ["Kod aplikasi pengesah", "Authenticator app code"], other: ["Guna e-mel lain", "Use another email"],
  sent: ["Kod dihantar ke {email}. Semak juga folder spam.", "Code sent to {email}. Check your spam folder too."],
  failed: ["Tidak berjaya. Semak dan cuba lagi.", "That didn't work. Check and try again."],
  wait: ["Terlalu banyak percubaan. Cuba lagi sebentar nanti.", "Too many tries. Try again in a little while."],
  ended: ["Aplikasi ini telah tamat", "This app has ended"],
  endedText: ["Aplikasi Papan RSVP berhenti 30 hari selepas majlis. Senarai RSVP, ucapan dan hadiah anda masih ada dalam Kad saya, dan boleh dimuat turun sebagai CSV.",
    "The RSVP board app stops 30 days after the event. Your RSVPs, wishes and gifts are still in My cards, where you can download them as CSV."],
  openAccount: ["Buka Kad saya", "Open My cards"], remove: ["Anda boleh membuang ikon ini dari skrin utama.", "You can remove this icon from your home screen."]
};
const t = (k, vars = {}) => String(T[k][en ? 1 : 0]).replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? "");
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.startsWith("on") ? el.addEventListener(k.slice(2), v) : v !== false && v != null && el.setAttribute(k, v === true ? "" : v);
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
};

const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const android = /android/i.test(navigator.userAgent);
const day = $('meta[name="warkah-event-day"]')?.content || "";
const ended = /^\d{4}-\d{2}-\d{2}$/.test(day) && Date.now() > Date.parse(`${day}T23:59:59+08:00`) + 30 * 86_400_000;
const slug = location.pathname.split("/")[1] || "";

if ("serviceWorker" in navigator && !ended) navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => {});

const shell = $(".admin-shell");

// ---------- the end of the app: 30 days after the event, inside the installed app only (the board on the web is unchanged)
if (ended && standalone && shell) {
  navigator.serviceWorker?.getRegistrations?.().then((rs) => rs.forEach((r) => r.unregister()));
  caches?.delete?.("warkah-board-v1");
  shell.replaceChildren(h("section", { class: "admin-panel wk-app-ended" },
    h("img", { src: "/brand/pwa/card-192.png", alt: "", width: 72, height: 72 }),
    h("h1", {}, t("ended")), h("p", {}, t("endedText")),
    h("a", { class: "admin-button admin-primary", href: "/app/cards" }, t("openAccount")),
    h("p", { class: "wk-app-small" }, t("remove"))));
} else if (shell) {
  offlineBar();
  if (standalone) inAppSignIn();
  else if (!ended) installPanel();
}

// ---------- no connection: say the lists are the last ones loaded
function offlineBar() {
  const bar = h("p", { class: "wk-app-offline", role: "status", hidden: true }, t("offline"));
  shell.prepend(bar);
  const paint = () => { bar.hidden = navigator.onLine; };
  addEventListener("online", paint); addEventListener("offline", paint); paint();
}

// ---------- "Pasang di telefon", for the signed-in owner only (shown once the board's lists have loaded)
function installPanel() {
  const key = `wk-app-dismissed:${slug}`;
  if (localStorage.getItem(key)) return;
  let prompt = null;
  const action = h("div", { class: "wk-app-actions" });
  const steps = h("ol", { class: "wk-app-steps", hidden: true });
  const panel = h("section", { class: "admin-panel wk-app-install", hidden: true, "aria-label": t("install") },
    h("img", { src: "/brand/pwa/card-192.png", alt: "", width: 56, height: 56 }),
    h("div", { class: "wk-app-copy" }, h("strong", {}, t("install")), h("p", {}, t("installText")), action, steps),
    h("button", { type: "button", class: "wk-app-close", "aria-label": t("later"), onclick: () => { localStorage.setItem(key, "1"); panel.remove(); } }, "×"));
  const showSteps = (list) => {
    steps.replaceChildren(...T[list][en ? 1 : 0].map((s) => h("li", {}, s)));
    action.replaceChildren(h("button", { type: "button", class: "admin-button", onclick: () => { steps.hidden = !steps.hidden; } }, t("how")));
  };
  const paint = () => {
    if (prompt) action.replaceChildren(h("button", { type: "button", class: "admin-button admin-primary", onclick: async () => {
      prompt.prompt();
      const { outcome } = await prompt.userChoice.catch(() => ({}));
      if (outcome === "accepted") panel.remove();
      prompt = null; paint();
    } }, t("installBtn")));
    else if (ios) showSteps("ios");
    else if (android) showSteps("android");
    else { panel.hidden = true; return; }
    panel.hidden = !signedIn();
  };
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt = e; paint(); });
  addEventListener("appinstalled", () => panel.remove());
  $(".admin-header")?.after(panel);
  const dash = $("#dashboard");
  const signedIn = () => !!dash && !dash.hidden;
  if (dash) new MutationObserver(paint).observe(dash, { attributes: true, attributeFilter: ["hidden"] });
  paint();
}

// ---------- sign-in inside the installed app: email, the emailed code, then the authenticator code for staff accounts
function inAppSignIn() {
  const box = $("#signin .admin-signin-actions");
  if (!box) return;
  let email = "", needsAuth = false;
  const note = h("p", { class: "admin-status wk-app-note", role: "status" });
  const post = (path, body) => fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" })
    .then(async (r) => ({ ok: r.ok, error: (await r.json().catch(() => ({}))).error }));
  const problem = (error) => /rate_limited|retry_later|too_many/.test(error || "") ? t("wait") : t("failed");
  const askEmail = () => {
    const input = h("input", { type: "email", name: "email", autocomplete: "email", inputmode: "email", required: true, value: email, "aria-label": t("email"), placeholder: t("email") });
    box.replaceChildren(h("form", { class: "wk-app-form", onsubmit: async (e) => {
      e.preventDefault(); email = input.value.trim(); note.textContent = "";
      const r = await post("/api/auth/otp/request", { email });
      if (r.ok || r.error === "retry_later") askCode(); else note.textContent = problem(r.error);
    } }, input, h("button", { class: "admin-button admin-primary", type: "submit" }, t("sendCode"))), note);
    input.focus();
  };
  const askCode = () => {
    const code = h("input", { type: "text", name: "code", autocomplete: "one-time-code", inputmode: "numeric", pattern: "[0-9]{6}", maxlength: 6, required: true, "aria-label": t("code"), placeholder: t("code") });
    const auth = h("input", { type: "text", name: "authenticator", autocomplete: "one-time-code", inputmode: "numeric", maxlength: 6, "aria-label": t("auth"), placeholder: t("auth"), hidden: !needsAuth });
    note.textContent = t("sent", { email });
    box.replaceChildren(h("form", { class: "wk-app-form", onsubmit: async (e) => {
      e.preventDefault();
      const body = { email, code: code.value.trim(), ...(needsAuth ? { authenticator: auth.value.trim() } : {}) };
      const r = await post("/api/auth/otp/verify", body);
      if (r.ok) return location.reload();
      if (r.error === "authenticator_required") { needsAuth = true; auth.hidden = false; auth.focus(); note.textContent = t("auth"); return; }
      note.textContent = problem(r.error);
    } }, code, auth, h("button", { class: "admin-button admin-primary", type: "submit" }, t("signIn")),
      h("button", { class: "admin-button", type: "button", onclick: () => { needsAuth = false; askEmail(); } }, t("other"))), note);
    code.focus();
  };
  askEmail();
}
