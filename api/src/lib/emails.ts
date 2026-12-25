import type { EmailMessage } from "./email";

// The emails we send. Each returns the message without a recipient. Text first, HTML second; every value that comes from a user
// (couple names, event names) goes through escapeHtml in the HTML and oneLine in subjects.

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** A subject must be one line, whatever a user typed. */
export const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

type Content = Omit<EmailMessage, "to">;

/** Where the brand pictures live. They are public files of the site (public/brand), so any inbox can fetch them. */
export const BRAND_ORIGIN = "https://kad.warkah.com.my";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const INK = "#1F1A17";
const MUTED = "#756B65";
const LINE = "#ECE7E2";

/**
 * The look every email shares: a plain white page, the Warkah wax seal at the top, the message in one clean sans-serif, and a quiet footer.
 * Built with tables and inline styles because that is what mail programs render reliably. The seal has alt text, so the message reads the
 * same with images switched off.
 */
function layout(preheader: string, body: string): string {
  const base = BRAND_ORIGIN;
  return (
    `<!doctype html><html lang="ms"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Warkah Kad</title></head>` +
    `<body style="margin:0;padding:0;background:#FFFFFF">` +
    `<span style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${escapeHtml(preheader)}</span>` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF"><tr><td align="center" style="padding:40px 20px 32px">` +
    `<table role="presentation" width="480" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:480px">` +
    `<tr><td align="center" style="padding:0 0 32px"><img src="${base}/brand/email-seal.png" width="76" height="76" alt="Warkah Kad" style="display:block;margin:0 auto;border:0"></td></tr>` +
    `<tr><td style="font-family:${SANS};font-size:15px;line-height:24px;color:${INK}">${body}` +
    `<p style="margin:28px 0 0;font-family:${SANS};font-size:15px;line-height:22px;color:${INK}">Yang benar,<br><span style="color:${MUTED}">Pasukan Warkah Kad</span></p></td></tr>` +
    `<tr><td align="center" style="padding:36px 0 0"><div style="height:1px;line-height:1px;font-size:1px;background:${LINE}">&nbsp;</div></td></tr>` +
    `<tr><td align="center" style="padding:20px 0 0;font-family:${SANS};font-size:12px;line-height:19px;color:${MUTED}">` +
    `<a href="mailto:hello@warkah.com.my" style="color:${MUTED};text-decoration:underline">hello@warkah.com.my</a> &middot; <a href="${base}" style="color:${MUTED};text-decoration:underline">${escapeHtml(base.replace(/^https?:\/\//, ""))}</a><br>` +
    `E-mel ini dihantar secara automatik oleh Warkah Kad.<br>This email was sent automatically by Warkah Kad.` +
    `</td></tr></table></td></tr></table></body></html>`
  );
}

const rule = `<div style="height:1px;line-height:1px;font-size:1px;background:${LINE};margin:26px 0">&nbsp;</div>`;
const heading = (t: string) => `<p style="margin:0 0 18px;font-family:${SANS};font-size:21px;line-height:28px;font-weight:600;color:${INK}">${t}</p>`;
const para = (t: string, style = "") => `<p style="margin:0 0 14px;${style}">${t}</p>`;
const small = (t: string) => `<p style="margin:0 0 10px;font-size:13px;line-height:20px;color:${MUTED}">${t}</p>`;
const label = (t: string) => `<p style="margin:0 0 8px;font-size:11px;line-height:16px;letter-spacing:1.5px;text-transform:uppercase;color:${MUTED}">${t}</p>`;
export function otpEmail(code: string, minutes: number): Content {
  const subject = `Kod log masuk Warkah Kad: ${code}`;
  const text =
    `Salam sejahtera,\n\n` +
    `Kami menerima permintaan log masuk ke akaun Warkah Kad anda. Kod pengesahan anda: ${code}\nSah selama ${minutes} minit. Jangan kongsi kod ini.\n\n` +
    `Your Warkah Kad sign-in code: ${code}\nValid for ${minutes} minutes. Do not share it.\n\n` +
    `Jika anda tidak memintanya, abaikan e-mel ini. / If you did not request this, ignore this email.\n\n` +
    `Yang benar,\nPasukan Warkah Kad\nhello@warkah.com.my`;
  const codeBox =
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 20px"><tr><td align="center" style="border:1px solid ${LINE};border-radius:8px;padding:22px 12px">` +
    `<div style="font-family:${SANS};font-size:11px;letter-spacing:2px;text-transform:uppercase;color:${MUTED};margin-bottom:10px">Kod pengesahan / Verification code</div>` +
    `<div style="font-family:${SANS};font-size:36px;line-height:42px;letter-spacing:10px;font-weight:600;color:${INK};padding-left:10px">${escapeHtml(code)}</div></td></tr></table>`;
  const html = layout(
    `Kod Warkah Kad: ${code}`,
    heading("Kod pengesahan log masuk") +
      para("Salam sejahtera,") +
      para("Kami menerima permintaan log masuk ke akaun Warkah Kad anda. Sila masukkan kod di bawah untuk meneruskan.") +
      codeBox +
      para(`Sah selama ${minutes} minit. Jangan kongsi kod ini dengan sesiapa, termasuk pihak yang mengaku mewakili Warkah.`) +
      small("Jika anda tidak memintanya, abaikan e-mel ini.") +
      rule +
      label("In English") +
      para(`Your Warkah Kad sign-in code is shown above. Valid for ${minutes} minutes. Do not share it with anyone.`, "font-size:14px;line-height:22px;") +
      small("If you did not request this, you can ignore this email.")
  );
  return { subject, text, html, tags: [{ name: "kind", value: "otp" }] };
}

export function signInAlert(now: number): Content {
  const time = new Intl.DateTimeFormat("en-MY", {
    timeZone: "Asia/Kuala_Lumpur", dateStyle: "medium", timeStyle: "short"
  }).format(now) + " (MYT)";
  const subject = "Warkah Kad · Log masuk baharu / New sign-in";
  const ms = "Kami mengesan log masuk baharu ke akaun Warkah Kad anda.";
  const action = "Jika ini bukan anda, lindungi akaun e-mel anda dan pilih Log keluar semua peranti dalam menu Keselamatan.";
  const en = "We detected a new sign-in to your Warkah Kad account. If this was not you, secure your email account and log out everywhere in Security.";
  return {
    subject,
    text: [ms, time, action, en, "Pasukan Warkah Kad", BRAND_ORIGIN].join("\n\n"),
    html: layout(ms, heading("Log masuk baharu") + para(ms) + para(escapeHtml(time)) + para(action) + rule + label("In English") + para(en))
  };
}

/**
 * About a week before a card is removed (60 days after its event): what goes, when, and what to save first. `link` opens the card in the
 * account (its guest list, for a card website). Names may be empty (a draft with a date but no names yet).
 */
export function removalNotice(o: { names: string; removeAt: number; link: string; website: boolean }): Content {
  const day = (locale: string) => new Intl.DateTimeFormat(locale, { timeZone: "Asia/Kuala_Lumpur", day: "numeric", month: "long", year: "numeric" }).format(o.removeAt);
  const ms = day("ms-MY"), en = day("en-MY");
  const which = o.names ? `kad ${o.names}` : "kad anda";
  const whichEn = o.names ? `the card for ${o.names}` : "your card";
  const subject = oneLine(`Warkah Kad · ${o.names ? o.names + " · " : ""}Kad akan dipadam pada ${ms} / Card removed on ${en}`);
  const msBody = o.website
    ? `Majlis anda sudah berlalu. Seperti yang dinyatakan dalam notis privasi kami, ${which} akan dipadam secara automatik pada ${ms} (60 hari selepas majlis): pautan kad akan ditutup, dan senarai RSVP, ucapan tetamu, pilihan hadiah serta gambar dan fail kad akan dipadam.`
    : `Majlis anda sudah berlalu. Seperti yang dinyatakan dalam notis privasi kami, ${which} akan dipadam secara automatik pada ${ms} (60 hari selepas majlis), bersama butiran dan fail yang disediakan untuk anda.`;
  const msAction = o.website ? "Muat turun senarai tetamu dan ucapan (fail CSV) sebelum tarikh itu jika anda mahu menyimpannya." : "Muat turun fail anda sebelum tarikh itu jika anda mahu menyimpannya.";
  const enBody = o.website
    ? `Your event has passed. As our privacy notice explains, ${whichEn} will be removed automatically on ${en} (60 days after the event): the card's link will close, and its RSVPs, guest wishes, gift choices, photos and files will be deleted. Download your guest list and wishes (CSV files) before then if you want to keep them.`
    : `Your event has passed. As our privacy notice explains, ${whichEn} will be removed automatically on ${en} (60 days after the event), with its details and the files prepared for you. Download your files before then if you want to keep them.`;
  const keep = "Rekod pembayaran anda disimpan. / Your payment records are kept.";
  const button = `<p style="margin:6px 0 20px"><a href="${escapeHtml(o.link)}" style="display:inline-block;background:${INK};color:#FFFFFF;text-decoration:none;font-family:${SANS};font-size:14px;font-weight:600;padding:11px 18px;border-radius:8px">${o.website ? "Buka senarai tetamu" : "Buka kad saya"}</a></p>`;
  return {
    subject,
    text: ["Salam sejahtera,", msBody, msAction, o.link, enBody, keep, "Yang benar,\nPasukan Warkah Kad\nhello@warkah.com.my"].join("\n\n"),
    html: layout(`Kad akan dipadam pada ${ms}`,
      heading("Kad anda akan dipadam") + para("Salam sejahtera,") + para(escapeHtml(msBody)) + para(escapeHtml(msAction)) + button +
      small(escapeHtml(keep)) + rule + label("In English") + para(escapeHtml(enBody), "font-size:14px;line-height:22px;")),
    tags: [{ name: "kind", value: "card_removal" }]
  };
}
