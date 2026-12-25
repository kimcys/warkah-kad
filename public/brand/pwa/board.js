// Warkah Kad · the couple's app. The Worker adds this script to every live card's Papan RSVP (/<slug>/admin/, api/src/lib/card-app.ts).
// It adds what the board needs to work as an app on a phone, and changes nothing else on the board:
//   - the service worker (sw.js beside the board), so the app opens with the last data it loaded when there is no connection
//   - "Pasang di telefon": the install button where the browser offers one (Android, Chrome), the Add to Home Screen steps on iPhone
//   - sign-in inside the installed app (an installed app on iPhone does not share Safari's sign-in)
//   - the end of the app: 30 days after the event the installed app says so; the lists stay in Kad saya
const $ = (s) => document.querySelector(s);
// The board's language (the card's): Bahasa Melayu, English, 中文 or தமிழ், in that order in every entry below.
const LANG = { en: 1, zh: 2, ta: 3 }[(document.documentElement.lang || "ms").slice(0, 2)] ?? 0;
const T = {
  install: ["Pasang Papan RSVP di telefon", "Put your RSVP board on your phone", "把出席回复管理安装到手机", "வருகைப் பதில் நிர்வாகத்தை உங்கள் தொலைபேசியில் நிறுவுங்கள்"],
  installText: ["Buka RSVP dan ucapan tetamu terus dari skrin utama telefon, seperti aplikasi. Tiada muat turun dari App Store atau Play Store.",
    "Open your guests' RSVPs and wishes straight from your phone's home screen, like an app. Nothing to download from the App Store or Play Store.",
    "像应用一样，直接从手机主屏幕查看宾客的出席回复和祝福。无需从 App Store 或 Play Store 下载。",
    "விருந்தினர்களின் வருகைப் பதில்களையும் வாழ்த்துகளையும் ஒரு செயலியைப் போல தொலைபேசியின் முகப்புத் திரையிலிருந்தே திறக்கலாம். App Store அல்லது Play Store இலிருந்து பதிவிறக்க வேண்டியதில்லை."],
  installBtn: ["Pasang aplikasi", "Install the app", "安装应用", "செயலியை நிறுவு"],
  how: ["Cara pasang", "How to add it", "安装方法", "நிறுவும் முறை"],
  later: ["Tutup", "Close", "关闭", "மூடு"],
  ios: [["Tekan butang Kongsi (petak dengan anak panah ke atas) di bawah atau atas skrin.", "Pilih “Tambah ke Skrin Utama” (Add to Home Screen).", "Tekan “Tambah” (Add). Ikon mohor Warkah akan muncul di skrin utama."],
    ["Tap the Share button (the square with an arrow) at the bottom or top of the screen.", "Choose “Add to Home Screen”.", "Tap “Add”. The Warkah seal appears on your home screen."],
    ["点按屏幕底部或顶部的“分享”按钮（带向上箭头的方框）。", "选择“添加到主屏幕”（Add to Home Screen）。", "点按“添加”（Add）。Warkah 印章图标会出现在主屏幕上。"],
    ["திரையின் கீழே அல்லது மேலே உள்ள பகிர் பொத்தானை (மேல்நோக்கிய அம்புக்குறியுடன் கூடிய சதுரம்) தட்டுங்கள்.", "“முகப்புத் திரையில் சேர்” (Add to Home Screen) என்பதைத் தேர்ந்தெடுங்கள்.", "“சேர்” (Add) என்பதைத் தட்டுங்கள். Warkah முத்திரை முகப்புத் திரையில் தோன்றும்."]],
  android: [["Tekan menu pelayar (⋮) di penjuru atas.", "Pilih “Pasang aplikasi” atau “Tambah ke skrin utama”."],
    ["Tap the browser menu (⋮) in the top corner.", "Choose “Install app” or “Add to Home screen”."],
    ["点按右上角的浏览器菜单（⋮）。", "选择“安装应用”或“添加到主屏幕”。"],
    ["மேல் மூலையில் உள்ள உலாவி மெனுவை (⋮) தட்டுங்கள்.", "“செயலியை நிறுவு” அல்லது “முகப்புத் திரையில் சேர்” என்பதைத் தேர்ந்தெடுங்கள்."]],
  offline: ["Luar talian · ini data terakhir yang dimuatkan", "Offline · showing the last data loaded", "离线 · 显示最后载入的资料", "இணைப்பு இல்லை · கடைசியாக ஏற்றிய தரவு காட்டப்படுகிறது"],
  email: ["E-mel", "Email", "电子邮件", "மின்னஞ்சல்"], sendCode: ["Hantar kod", "Send code", "发送验证码", "குறியீட்டை அனுப்பு"],
  code: ["Kod 6 digit dari e-mel", "6-digit code from your email", "电子邮件中的 6 位验证码", "மின்னஞ்சலில் வந்த 6 இலக்கக் குறியீடு"],
  signIn: ["Log masuk", "Sign in", "登录", "உள்நுழைக"], auth: ["Kod aplikasi pengesah", "Authenticator app code", "身份验证器应用代码", "அங்கீகரிப்புச் செயலிக் குறியீடு"],
  other: ["Guna e-mel lain", "Use another email", "使用其他电子邮件", "வேறு மின்னஞ்சலைப் பயன்படுத்து"],
  sent: ["Kod dihantar ke {email}. Semak juga folder spam.", "Code sent to {email}. Check your spam folder too.", "验证码已发送至 {email}。也请查看垃圾邮件文件夹。", "குறியீடு {email} க்கு அனுப்பப்பட்டது. ஸ்பேம் கோப்புறையையும் பாருங்கள்."],
  failed: ["Tidak berjaya. Semak dan cuba lagi.", "That didn't work. Check and try again.", "未成功。请检查后再试。", "வெற்றிபெறவில்லை. சரிபார்த்து மீண்டும் முயலுங்கள்."],
  wait: ["Terlalu banyak percubaan. Cuba lagi sebentar nanti.", "Too many tries. Try again in a little while.", "尝试次数过多。请稍后再试。", "அதிக முயற்சிகள். சிறிது நேரம் கழித்து மீண்டும் முயலுங்கள்."],
  ended: ["Aplikasi ini telah tamat", "This app has ended", "此应用已结束", "இந்தச் செயலி முடிவடைந்தது"],
  endedText: ["Aplikasi Papan RSVP berhenti 30 hari selepas majlis. Senarai RSVP, ucapan dan hadiah anda masih ada dalam Kad saya, dan boleh dimuat turun sebagai CSV.",
    "The RSVP board app stops 30 days after the event. Your RSVPs, wishes and gifts are still in My cards, where you can download them as CSV.",
    "出席回复管理应用在婚礼 30 天后停止。您的出席回复、祝福和礼物仍保存在“我的请柬”中，可下载为 CSV。",
    "வருகைப் பதில் நிர்வாகச் செயலி நிகழ்வுக்கு 30 நாட்களுக்குப் பிறகு நின்றுவிடும். உங்கள் வருகைப் பதில்கள், வாழ்த்துகள், பரிசுகள் “எனது அழைப்பிதழ்கள்” பகுதியில் இருக்கும்; அவற்றை CSV ஆகப் பதிவிறக்கலாம்."],
  openAccount: ["Buka Kad saya", "Open My cards", "打开我的请柬", "எனது அழைப்பிதழ்களைத் திற"],
  remove: ["Anda boleh membuang ikon ini dari skrin utama.", "You can remove this icon from your home screen.", "您可以从主屏幕移除此图标。", "இந்த ஐகானை முகப்புத் திரையிலிருந்து நீக்கலாம்."]
};
const t = (k, vars = {}) => String(T[k][LANG] ?? T[k][0]).replace(/\{(\w+)\}/g, (_, v) => vars[v] ?? "");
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
    steps.replaceChildren(...(T[list][LANG] ?? T[list][0]).map((s) => h("li", {}, s)));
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
