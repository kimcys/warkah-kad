// The printed products' prices, for both the site (src/lib/print-prices.js) and the Worker (api/src/lib/payments.ts): one list.
// Physical-card prices follow the market rate the owner chose (Dec 2026); change them here only.
export const PRINT_PDF = { label: "PDF A6", priceRM: 15 };
export const PRINT_SIZE = "A6";
/** The motion video ("Video gerak"): a 30 s invitation film of the design, 9:16 MP4. Promo: wasRM shown struck through. */
export const VIDEO = { label: "Video gerak", priceRM: 29, wasRM: 49, seconds: 30 };
export const PRINT_DIMENSIONS = "105 × 148 mm";
/** [number of cards, price of the entire pack in RM before shipping] */
export const PRINT_CARDS = [
  [50, 68], [100, 115], [150, 155], [200, 185], [250, 215], [300, 245], [350, 265],
  [400, 280], [500, 300], [600, 330], [700, 365], [800, 410], [1000, 495]
];
/** Posting printed cards (Pos Laju / courier), by where they go: the owner's rates (Dec 2026). */
export const PRINT_DELIVERY = { semenanjung: { label: "Semenanjung Malaysia", priceRM: 10 }, borneo: { label: "Sabah, Sarawak & Labuan", priceRM: 15 } };
/**
 * How long each product takes after payment, as the owner confirmed (Dec 2026), in working days. The website card is ready at once;
 * printed cards are then posted (PRINT_DELIVERY). The site's wording for these is deliveryNote / deliveryShort in src/lib/print-prices.js.
 */
export const DELIVERY = { ecard: { min: 0, max: 0 }, pdf: { min: 3, max: 5 }, video: { min: 3, max: 5 }, print: { min: 5, max: 8 } };
export const BORNEO_STATES = ["Sabah", "Sarawak", "W.P. Labuan"];
export const MY_STATES = ["Johor", "Kedah", "Kelantan", "Melaka", "Negeri Sembilan", "Pahang", "Perak", "Perlis", "Pulau Pinang", "Selangor", "Terengganu", "W.P. Kuala Lumpur", "W.P. Putrajaya", "Sabah", "Sarawak", "W.P. Labuan"];

/** One pack per order. Leave shipping and total unset until the destination is known. */
export function printQuote(quantity, state = "") {
  const pack = PRINT_CARDS.find(([n]) => n === quantity);
  if (!pack) return null;
  const cardsSen = pack[1] * 100;
  const shipping = !MY_STATES.includes(state) ? null
    : BORNEO_STATES.includes(state) ? PRINT_DELIVERY.borneo : PRINT_DELIVERY.semenanjung;
  return { cardsSen, shipping, totalSen: shipping ? cardsSen + shipping.priceRM * 100 : null };
}

export function printPriceSen(size, quantity, state) {
  return size === PRINT_SIZE ? printQuote(quantity, state)?.totalSen ?? null : null;
}
