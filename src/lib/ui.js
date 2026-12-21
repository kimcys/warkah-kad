import { h } from "./dom.js";
import { t } from "./i18n.js";
import { createControls } from "../../vendor/warkah-ui/index.js";
export const { uiButton, uiField, uiStatus, uiSaveIndicator, uiDialog, uiMenu } = createControls(h, (...args) => t(...args));
