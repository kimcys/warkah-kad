// The printed products' prices, for both the site (src/lib/print-prices.js) and the Worker (api/src/lib/payments.ts): one list.
// Physical-card prices follow the market rate the owner chose (Dec 2026); change them here only.
export const PRINT_PDF = { label: "PDF (A5/A6)", priceRM: 15 };
export const PRINT_SIZES = { A6: "105 × 148 mm", A5: "148 × 210 mm" };
/** [quantity, A6 price RM, A5 price RM] */
export const PRINT_CARDS = [
  [50, 68, 98], [100, 115, 175], [150, 155, 267], [200, 185, 340], [250, 215, 410], [300, 245, 465], [350, 265, 510],
  [400, 280, 550], [500, 300, 640], [600, 330, 730], [700, 365, 815], [800, 410, 845], [1000, 495, 980]
];
/** Posting printed cards (Pos Laju / courier), by where they go. PLACEHOLDER rates: set the real ones before taking orders. */
export const PRINT_DELIVERY = { semenanjung: { label: "Semenanjung Malaysia", priceRM: 10 }, borneo: { label: "Sabah, Sarawak & Labuan", priceRM: 15 } };
export const BORNEO_STATES = ["Sabah", "Sarawak", "W.P. Labuan"];
export const MY_STATES = ["Johor", "Kedah", "Kelantan", "Melaka", "Negeri Sembilan", "Pahang", "Perak", "Perlis", "Pulau Pinang", "Selangor", "Terengganu", "W.P. Kuala Lumpur", "W.P. Putrajaya", "Sabah", "Sarawak", "W.P. Labuan"];

/** The price of printed cards in sen (cards + posting), or null for a quantity or size not on the list. */
export function printPriceSen(size, quantity, state) {
  const row = PRINT_CARDS.find(([n]) => n === quantity);
  if (!row || (size !== "A5" && size !== "A6")) return null;
  const cards = size === "A6" ? row[1] : row[2];
  const post = BORNEO_STATES.includes(state) ? PRINT_DELIVERY.borneo.priceRM : PRINT_DELIVERY.semenanjung.priceRM;
  return (cards + post) * 100;
}
