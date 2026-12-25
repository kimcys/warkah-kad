// Keselamatan akaun: the signed-in sessions (each can be ended) and the recent sign-ins, from /api/auth/security. In the language on screen
// (t(), with the four dictionaries), like the rest of the account pages.
import { h } from "./dom.js";
import { getLang, t } from "./i18n.js";

const LOCALE = { ms: "ms-MY", en: "en-MY", zh: "zh-Hans-MY", ta: "ta-MY" };

export async function securityDialog(api) {
  const status = h("p", { role: "status" }, t("Memuatkan…"));
  const close = h("button", { type: "button", class: "btn wk-btn" }, t("Tutup"));
  const revoke = h("button", { type: "button", class: "btn wk-btn" }, t("Log keluar semua peranti"));
  const dialog = h("dialog", { "aria-labelledby": "security-title" },
    h("h2", { id: "security-title" }, t("Keselamatan akaun")), status, revoke, " ", close);
  dialog.style.cssText = "margin:auto;padding:24px;border:1px solid #ddd;border-radius:16px;width:min(92vw,440px);max-height:80dvh;overflow:auto;color:#302925;background:white;line-height:1.65";
  close.onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  revoke.onclick = async () => {
    revoke.disabled = true;
    try { await api.signOutAll(); location.replace("/app"); }
    catch { revoke.disabled = false; status.textContent = t("Gagal log keluar. Cuba lagi."); }
  };
  try {
    const { sessions, events } = await api.security();
    const times = events.filter(e => (e.action === "POST /api/auth/otp/verify" && e.status === 200) || e.action === "GET /api/auth/google/callback");
    const date = ms => new Date(ms).toLocaleString(LOCALE[getLang()] || "ms-MY");
    const rows = sessions.map(session => {
      const end = h("button", { type: "button", class: "btn wk-btn" }, t("Tamatkan"));
      const row = h("span", {}, h("br"), date(session.created_at), " · ", session.is_current ? t("Sesi ini") : end);
      end.onclick = async () => {
        end.disabled = true;
        try { await api.endSession(session.public_id); row.remove(); }
        catch { end.disabled = false; end.textContent = t("Cuba lagi"); }
      };
      return row;
    });
    status.replaceChildren(t("Sesi aktif"), ...rows,
      h("br"), t("Log masuk terkini"), ...times.slice(0, 6).map(e =>
        h("span", {}, h("br"), date(e.occurred_at))));
  } catch { status.textContent = t("Sila log masuk semula."); }
}
