import { h } from "./dom.js";

export async function securityDialog(api) {
  const en = document.documentElement.lang === "en";
  const label = (ms, english) => en ? english : ms;
  const status = h("p", { role: "status" }, label("Memuatkan…", "Loading…"));
  const close = h("button", { type: "button", class: "btn wk-btn" }, label("Tutup", "Close"));
  const revoke = h("button", { type: "button", class: "btn wk-btn" }, label("Log keluar semua peranti", "Log out everywhere"));
  const dialog = h("dialog", { "aria-labelledby": "security-title" },
    h("h2", { id: "security-title" }, label("Keselamatan akaun", "Account security")), status, revoke, " ", close);
  dialog.style.cssText = "margin:auto;padding:24px;border:1px solid #ddd;border-radius:16px;width:min(92vw,440px);max-height:80dvh;overflow:auto;color:#302925;background:white;line-height:1.65";
  close.onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
  revoke.onclick = async () => {
    revoke.disabled = true;
    try { await api.signOutAll(); location.replace("/app"); }
    catch { revoke.disabled = false; status.textContent = label("Gagal log keluar. Cuba lagi.", "Sign-out failed. Try again."); }
  };
  try {
    const { sessions, events } = await api.security();
    const times = events.filter(e => (e.action === "POST /api/auth/otp/verify" && e.status === 200) || e.action === "GET /api/auth/google/callback");
    const date = ms => new Date(ms).toLocaleString(en ? "en-MY" : "ms-MY");
    const rows = sessions.map(session => {
      const end = h("button", { type: "button", class: "btn wk-btn" }, label("Tamatkan", "End session"));
      const row = h("span", {}, h("br"), date(session.created_at), " · ", session.is_current ? label("Sesi ini", "This session") : end);
      end.onclick = async () => {
        end.disabled = true;
        try { await api.endSession(session.public_id); row.remove(); }
        catch { end.disabled = false; end.textContent = label("Cuba lagi", "Retry"); }
      };
      return row;
    });
    status.replaceChildren(label("Sesi aktif", "Active sessions"), ...rows,
      h("br"), label("Log masuk terkini", "Recent sign-ins"), ...times.slice(0, 6).map(e =>
        h("span", {}, h("br"), date(e.occurred_at))));
  } catch { status.textContent = label("Sila log masuk semula.", "Please sign in again."); }
}
