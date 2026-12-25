// Printed extras: the PDF and printed cards, and the motion video, bought with a design (products "pdf", "print" and "video"). The list lives in shared/print-prices.js.
import { DELIVERY } from "../../shared/print-prices.js";
import { t } from "./i18n.js";
export * from "../../shared/print-prices.js";

// How long each product takes (DELIVERY), said the same way wherever a customer chooses or has just paid. product: digital, pdf, print or video.
/** A short line, for the product picker and the price cards. */
export const deliveryShort = (product) => product === "print" ? t("Siap dalam {min}–{max} hari bekerja, tidak termasuk pos", DELIVERY.print)
  : product === "pdf" || product === "video" ? t("Siap dalam {min}–{max} hari bekerja", DELIVERY[product])
  : t("Pautan siap serta-merta selepas bayaran");
/** The full sentence, for the pay panel and the order's page. */
export const deliveryNote = (product) => product === "print" ? t("Kad bercetak siap dalam {min} hingga {max} hari bekerja selepas bayaran, kemudian dipos kepada anda.", DELIVERY.print)
  : product === "video" ? t("Video gerak siap dalam {min}–{max} hari bekerja selepas bayaran.", DELIVERY.video)
  : product === "pdf" ? t("E-kad PDF siap dalam {min}–{max} hari bekerja selepas bayaran.", DELIVERY.pdf)
  : t("Pautan e-kad boleh siap serta-merta selepas anda selesai mengisi butiran majlis dan membuat pembayaran.");
