import { h } from "./dom.js";
import { t } from "./i18n.js";
import { createConfirm } from "../../vendor/warkah-ui/index.js";
export const { confirmDialog } = createConfirm(h, (...args) => t(...args));
