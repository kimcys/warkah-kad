// The main date always remains the scheduled Gregorian date. Other calendars are print instructions.
import { invitingHosts, ceremonyFor, secondaryDate, supportsCeremony } from "@warkah/card-kit";

export const printProduct = product => product === "pdf" || product === "print" || product === "video";
export const calendars = ["gregorian", "hijri", "chinese", "tamil"];
export const ceremonyTitles = [
  "Walimatul Urus", "Majlis Akad Nikah", "Majlis Persandingan", "Majlis Bertandang",
  "Majlis Perkahwinan", "Majlis Resepsi", "Wedding Ceremony", "Wedding Reception",
  "Tea Ceremony 敬茶", "Wedding Banquet 喜宴", "婚礼", "婚禮",
  "Thirumanam திருமணம்", "Wedding Reception திருமண வரவேற்பு", "Mehendi", "Sangeet", "Anand Karaj"
];
export const defaultPrint = () => ({version:2,title:ceremonyTitles[0],mode:"islamic", bismillah:true, calendar:"hijri"});

export const defaultEcard = () => ({...defaultPrint(),version:2,mode:"islamic"});

// Older pilot drafts used the website's wording settings. Keep chosen values on reopen.
export function printDetails(draft) {
  if (!supportsCeremony(draft.theme)) return null;
  const old = draft.host?.wording;
  if (old?.calendar && !draft.host?.print) return {...old};
  const copy = old?.[old.mode];
  const islamic = old?.mode === "islamic";
  const legacy = old ? {
    title:old.title || (islamic ? ceremonyTitles[0] : "Majlis Perkahwinan"),
    alternate:old.alternate, bismillah:copy?.bismillah ?? islamic,
    calendar:(copy?.hijri ?? islamic) ? "hijri" : "gregorian"
  } : {};
  return {...defaultPrint(),...legacy,...draft.host?.print};
}

// Send only active fields to the designer, with the selected calendar frozen at checkout.
export function printBrief(draft) {
  const d = printDetails(draft);
  if (!d) return null;
  const title=d.title || ceremonyTitles[0];
  const profile=ceremonyFor(title,draft.lang || "ms",draft.host?.inviting?.mode);
  const calendar=d.calendar || profile.calendar;
  return {...profile,version:2,title:profile.title,titleKey:title,calendar,motherOnly:d.motherOnly,hosts:invitingHosts(draft).join("\n"),
    secondary:secondaryDate(draft.date?.start,calendar,draft.date?.timeZone || "Asia/Kuala_Lumpur",draft.lang || "ms")};
}
