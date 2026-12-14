// Ready-made colour palettes (40, in five groups) for the dress code (dressCode.colors): what guests are asked to wear. The card's own design colours are
// never changed by these. Each colour carries its exact hex (the paper family paints it as a dab) and a tone, blue or pink, for the
// themes that only show one of two tinted cards.
export const PALETTE_GROUPS = [["pastel", "Pastel"], ["bumi", "Tona bumi"], ["klasik", "Klasik"], ["terang", "Terang & raya"], ["neutral", "Neutral"]];
export const DRESS_PALETTES = [
  // pastel
  { id: "dusty-rose", group: "pastel", name: "Mawar Kering", colors: [["Mawar Kering", "#D8A7A7"], ["Merah Jambu Lembut", "#F1D3D3"], ["Mauve", "#A77E8A"]] },
  { id: "lavender", group: "pastel", name: "Lavender", colors: [["Lavender", "#B9A9D6"], ["Ungu Lilac", "#D9CDEA"], ["Ungu Tua", "#6E5A8A"]] },
  { id: "baby-blue", group: "pastel", name: "Biru Lembut", colors: [["Biru Muda", "#A9C1EA"], ["Biru Langit", "#D3E2F5"], ["Putih", "#FAFAF7"]] },
  { id: "peach", group: "pastel", name: "Pic & Koral", colors: [["Pic", "#F4C6A5"], ["Koral", "#E8907A"], ["Krim", "#F6EBDD"]] },
  { id: "pastel", group: "pastel", name: "Pastel Raya", colors: [["Merah Jambu", "#F3C6D3"], ["Kuning Mentega", "#F6E3A6"], ["Hijau Pudina", "#BFDCCB"], ["Biru Muda", "#C6D8F0"]] },
  { id: "blush-sage", group: "pastel", name: "Blush & Sage", colors: [["Blush", "#F2C9C4"], ["Hijau Sage", "#B7C4AA"], ["Krim", "#F3ECDF"]] },
  { id: "lilac-mint", group: "pastel", name: "Lilac & Pudina", colors: [["Lilac", "#CDB8E0"], ["Pudina", "#C3E3D2"], ["Putih", "#FAFAF7"]] },
  { id: "powder", group: "pastel", name: "Biru Serbuk", colors: [["Biru Serbuk", "#B8CCE4"], ["Kelabu Lembut", "#D9DCE1"], ["Perak", "#BFC3C8"]] },
  { id: "butter", group: "pastel", name: "Kuning Mentega", colors: [["Kuning Mentega", "#F4E1A1"], ["Krim", "#F6EEDC"], ["Hijau Pucuk", "#CFDDB0"]] },
  { id: "candy", group: "pastel", name: "Gula-gula", colors: [["Merah Jambu", "#F4B6C8"], ["Biru Bayi", "#BBD6F2"], ["Ungu Muda", "#D6C3EC"]] },
  // earth
  { id: "sage", group: "bumi", name: "Hijau Sage", colors: [["Hijau Sage", "#A8B5A0"], ["Krim", "#EFE6D2"], ["Hijau Zaitun", "#6B7A5A"]] },
  { id: "earth", group: "bumi", name: "Tona Bumi", colors: [["Terakota", "#C06A45"], ["Coklat Susu", "#B08968"], ["Pasir", "#DDC9AE"]] },
  { id: "rust", group: "bumi", name: "Karat & Krim", colors: [["Karat", "#A8502F"], ["Oren Bakar", "#D08A56"], ["Krim", "#F1E6D3"]] },
  { id: "mocha", group: "bumi", name: "Moka", colors: [["Moka", "#7B5B45"], ["Latte", "#C8A98A"], ["Susu", "#EFE4D6"]] },
  { id: "olive", group: "bumi", name: "Zaitun", colors: [["Zaitun", "#6F7449"], ["Khaki", "#BDB38A"], ["Krim", "#EEE7D4"]] },
  { id: "clay", group: "bumi", name: "Tanah Liat", colors: [["Tanah Liat", "#B9776A"], ["Merah Jambu Pasir", "#DDB4A5"], ["Coklat", "#7A5143"]] },
  { id: "forest", group: "bumi", name: "Hutan", colors: [["Hijau Hutan", "#2F4A3A"], ["Hijau Lumut", "#7C8D5E"], ["Coklat Kayu", "#8A6A4A"]] },
  { id: "desert", group: "bumi", name: "Gurun", colors: [["Pasir", "#D9C1A0"], ["Unta", "#B48A60"], ["Terakota", "#B5603E"], ["Krim", "#F2E8D8"]] },
  // classic
  { id: "navy-gold", group: "klasik", name: "Biru Laut & Emas", colors: [["Biru Laut", "#22324F"], ["Emas", "#C9A45C"], ["Putih Gading", "#F4EEE1"]] },
  { id: "maroon", group: "klasik", name: "Maroon Diraja", colors: [["Maroon", "#6B2119"], ["Merah Bata", "#9E3B2E"], ["Emas Pudar", "#D2B278"]] },
  { id: "emerald", group: "klasik", name: "Zamrud", colors: [["Hijau Zamrud", "#1F6B4F"], ["Hijau Pudina", "#BFDCCB"], ["Emas", "#C9A45C"]] },
  { id: "champagne", group: "klasik", name: "Champagne", colors: [["Champagne", "#E9D9BF"], ["Nude", "#D9B9A0"], ["Emas Mawar", "#C79C86"]] },
  { id: "royal", group: "klasik", name: "Ungu Diraja", colors: [["Ungu Diraja", "#4B2C5E"], ["Emas", "#C9A45C"], ["Lilac", "#CDB8E0"]] },
  { id: "wine", group: "klasik", name: "Wain", colors: [["Wain", "#5A1E2E"], ["Merah Jambu Debu", "#C9959E"], ["Krim", "#F1E6D9"]] },
  { id: "teal-gold", group: "klasik", name: "Teal & Emas", colors: [["Teal", "#1E5F63"], ["Emas", "#C9A45C"], ["Gading", "#F4EEE1"]] },
  { id: "rose-gold", group: "klasik", name: "Emas Mawar", colors: [["Emas Mawar", "#C79C86"], ["Blush", "#F2D5CC"], ["Perak", "#C9CCD1"]] },
  // bright and festive
  { id: "raya-green", group: "terang", name: "Hijau Raya", colors: [["Hijau Daun", "#3E8E5A"], ["Kuning Diraja", "#E8B83A"], ["Putih", "#FAFAF7"]] },
  { id: "fuchsia", group: "terang", name: "Fuchsia", colors: [["Fuchsia", "#C2347A"], ["Merah Jambu", "#F09CC4"], ["Emas", "#D6AE5E"]] },
  { id: "sunset", group: "terang", name: "Senja", colors: [["Oren Senja", "#E9824A"], ["Merah Jambu Koral", "#EE8E8E"], ["Ungu", "#8A5A9E"]] },
  { id: "ocean", group: "terang", name: "Lautan", colors: [["Biru Laut", "#1D6FA3"], ["Turkuois", "#4CB7B5"], ["Pasir", "#E7D7B8"]] },
  { id: "marigold", group: "terang", name: "Marigold", colors: [["Marigold", "#E9A426"], ["Merah", "#B8322B"], ["Hijau", "#3E7A4A"]] },
  { id: "tropical", group: "terang", name: "Tropika", colors: [["Hijau Palma", "#2E7D5B"], ["Merah Jambu", "#F28AA6"], ["Kuning", "#F4CF5D"]] },
  { id: "songket", group: "terang", name: "Songket", colors: [["Merah Songket", "#9C1F2E"], ["Emas", "#C9A045"], ["Hitam", "#1C1C1C"]] },
  { id: "cobalt", group: "terang", name: "Kobalt", colors: [["Biru Kobalt", "#2449A8"], ["Biru Muda", "#A9C1EA"], ["Putih", "#FAFAF7"]] },
  // neutral
  { id: "mono", group: "neutral", name: "Hitam & Putih", colors: [["Hitam", "#1C1C1C"], ["Kelabu", "#9A9A9A"], ["Putih", "#FAFAF7"]] },
  { id: "ivory", group: "neutral", name: "Gading", colors: [["Gading", "#F4EEE1"], ["Krim", "#EADFC9"], ["Beige", "#D6C6AA"]] },
  { id: "greige", group: "neutral", name: "Greige", colors: [["Greige", "#BDB3A6"], ["Kelabu Hangat", "#8E877E"], ["Putih Tulang", "#F1ECE3"]] },
  { id: "silver", group: "neutral", name: "Perak", colors: [["Perak", "#C9CCD1"], ["Kelabu Arang", "#4A4D52"], ["Putih", "#FAFAF7"]] },
  { id: "nude", group: "neutral", name: "Nude", colors: [["Nude", "#D9B9A0"], ["Pic Pudar", "#EBCDB8"], ["Coklat Muda", "#A88569"]] },
  { id: "charcoal-blush", group: "neutral", name: "Arang & Blush", colors: [["Arang", "#36393D"], ["Blush", "#F0C9C2"], ["Kelabu", "#B4B6B9"]] }
];

/** Blue or pink, for themes that only tint a card: cool hues (green to violet) are blue, the rest pink. */
export function toneOf(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max - min < 0.08) return "blue";
  let h = max === r ? ((g - b) / (max - min)) % 6 : max === g ? (b - r) / (max - min) + 2 : (r - g) / (max - min) + 4;
  h = (h * 60 + 360) % 360;
  return h >= 90 && h < 290 ? "blue" : "pink";
}

/** The dressCode.colors rows for a palette (shirt and dress alternate, so both garments show on the themes that draw one). */
export const paletteRows = (p) => p.colors.map(([label, hex], i) => ({ label, hex, tone: toneOf(hex), icon: i % 2 ? "dress" : "shirt" }));

// ---------- single colours, picked one by one (up to five) ----------
export const COLOUR_FAMILIES = [["merah", "Merah & merah jambu"], ["oren", "Oren & kuning"], ["hijau", "Hijau"], ["biru", "Biru"], ["ungu", "Ungu"], ["coklat", "Coklat & bumi"], ["neutral", "Putih, kelabu & hitam"]];
const LIBRARY = {
  merah: [["Blush", "#F2C9C4"], ["Merah Jambu Lembut", "#F1D3D3"], ["Merah Jambu", "#F3B6C8"], ["Mawar Kering", "#D8A7A7"], ["Merah Jambu Debu", "#C9959E"], ["Mauve", "#A77E8A"],
    ["Koral", "#E8907A"], ["Merah Jambu Terang", "#E86A92"], ["Fuchsia", "#C2347A"], ["Merah", "#C0392B"], ["Merah Bata", "#9E3B2E"], ["Merah Songket", "#9C1F2E"], ["Maroon", "#6B2119"], ["Wain", "#5A1E2E"]],
  oren: [["Pic", "#F4C6A5"], ["Aprikot", "#F2B482"], ["Oren", "#E9824A"], ["Oren Bakar", "#D08A56"], ["Kuning Mentega", "#F4E1A1"], ["Kuning", "#F4CF5D"], ["Marigold", "#E9A426"], ["Emas", "#C9A45C"], ["Emas Pudar", "#D2B278"]],
  hijau: [["Hijau Pudina", "#BFDCCB"], ["Hijau Pucuk", "#CFDDB0"], ["Hijau Sage", "#A8B5A0"], ["Hijau Lumut", "#7C8D5E"], ["Zaitun", "#6F7449"], ["Hijau Daun", "#3E8E5A"], ["Hijau Palma", "#2E7D5B"],
    ["Hijau Zamrud", "#1F6B4F"], ["Hijau Hutan", "#2F4A3A"], ["Teal", "#1E5F63"]],
  biru: [["Biru Langit", "#D3E2F5"], ["Biru Muda", "#A9C1EA"], ["Biru Serbuk", "#B8CCE4"], ["Biru Kelabu", "#7A8CA3"], ["Turkuois", "#4CB7B5"], ["Biru Laut", "#1D6FA3"], ["Biru Kobalt", "#2449A8"], ["Biru Gelap", "#22324F"]],
  ungu: [["Lilac", "#D9CDEA"], ["Lavender", "#B9A9D6"], ["Ungu Muda", "#CDB8E0"], ["Ungu", "#8A5A9E"], ["Ungu Tua", "#6E5A8A"], ["Ungu Diraja", "#4B2C5E"], ["Ungu Anggur", "#5B2A5E"]],
  coklat: [["Champagne", "#E9D9BF"], ["Pasir", "#DDC9AE"], ["Nude", "#D9B9A0"], ["Emas Mawar", "#C79C86"], ["Khaki", "#BDB38A"], ["Latte", "#C8A98A"], ["Unta", "#B48A60"], ["Coklat Susu", "#B08968"],
    ["Tanah Liat", "#B9776A"], ["Terakota", "#C06A45"], ["Karat", "#A8502F"], ["Coklat Kayu", "#8A6A4A"], ["Moka", "#7B5B45"], ["Coklat Gelap", "#4E3427"]],
  neutral: [["Putih", "#FAFAF7"], ["Putih Gading", "#F4EEE1"], ["Krim", "#EFE6D2"], ["Beige", "#D6C6AA"], ["Greige", "#BDB3A6"], ["Perak", "#C9CCD1"], ["Kelabu", "#9A9A9A"],
    ["Kelabu Hangat", "#8E877E"], ["Kelabu Arang", "#4A4D52"], ["Hitam", "#1C1C1C"]]
};
export const DRESS_COLOURS = Object.entries(LIBRARY).flatMap(([family, list]) => list.map(([label, hex]) => ({ label, hex, family })));

/** One dressCode.colors row for a picked colour (shirt and dress alternate, so both garments show on the themes that draw one). */
export const colourRow = (c, i) => ({ label: c.label, hex: c.hex, tone: toneOf(c.hex), icon: i % 2 ? "dress" : "shirt" });
