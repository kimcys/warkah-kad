// The programme's icons (aturcara[].icon) in the builder's form: the paper templates' own hand-drawn icons (the kit's timelineIcon),
// so what the customer picks is what the card draws.
import { timelineIcon } from "@warkah/card-kit";
import { h } from "./dom.js";

export function progIcon(name) {
  const s = h("span", { class: "lc-prog-ico", "aria-hidden": "true" });
  s.innerHTML = timelineIcon(name);
  return s;
}
