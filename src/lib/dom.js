import { WK_ICONS, ICON_ALIASES } from "./icons.js";
import { createDOM } from "../../vendor/warkah-ui/index.js";
export const { h, toast, icon } = createDOM(WK_ICONS, ICON_ALIASES);

// h() skips a child that is null, undefined or false, so the screens write `isOpen ? body() : null` and `p.kind === "print" ? details : null`
// everywhere. The browser's own replaceChildren(), append() and prepend() do not: they turn null into the text "null" on screen (the payment
// page said "null" under the thank-you, and every closed row of the staff screen had one). The screens call those directly in more than a
// hundred places, so they get the same rule here, once, for every element and fragment on the page, rather than a filter at each call.
// Only null, undefined and false are dropped: "" and 0 are still written, as the browser would.
const keep = (kid) => kid != null && kid !== false;
if (typeof Element !== "undefined" && !Element.prototype.replaceChildren.__warkahSkipsEmpty) {
  for (const proto of [Element.prototype, DocumentFragment.prototype, Document.prototype]) {
    for (const name of ["replaceChildren", "append", "prepend"]) {
      const native = proto[name];
      if (typeof native !== "function") continue;
      const safe = function (...kids) { return native.apply(this, kids.filter(keep)); };
      safe.__warkahSkipsEmpty = true;
      Object.defineProperty(proto, name, { value: safe, writable: true, configurable: true });
    }
  }
}
