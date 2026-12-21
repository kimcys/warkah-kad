export function createDOM(WK_ICONS, ICON_ALIASES) {
// Tiny helpers: build elements, escape text, toast, icons.
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k === "muted") el.muted = true;   // the attribute alone does not mute a script-created <video>, so autoplay would be blocked
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

let toastTimer;
let toastHide;
/** One toast at a time, bottom centre: an ink pill with a tick (or another icon), 2.4 s. Announced to screen readers; reduced motion only fades. */
function toast(message, iconName = "check") {
  const el = document.getElementById("toast");
  clearTimeout(toastTimer);
  clearTimeout(toastHide);
  el.replaceChildren(icon(iconName), h("span", {}, message));
  el.hidden = false;
  el.classList.remove("in");
  void el.offsetWidth; // restart the rise when a second toast replaces the first
  el.classList.add("in");
  toastTimer = setTimeout(() => { el.classList.remove("in"); toastHide = setTimeout(() => (el.hidden = true), 300); }, 2400);
}

// Older stroke icons that the v2 set (src/lib/icons.js) has no drawing for yet; every other name resolves to the v2 icon.
const LEGACY = {
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  camera: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7l1.5-3h5L16 7"/><circle cx="12" cy="13.5" r="3.5"/>',
  images: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="M21 16l-5-5-9 9"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
  video: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="M16 10l5-3v10l-5-3"/>',
  loop: '<path d="M17 2l3 3-3 3M4 11V9a4 4 0 014-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 01-4 4H4"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  forward: '<path d="M9 18l6-6-6-6"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/>',
  expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  share: '<path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  flip: '<path d="M4 12a8 8 0 0114-5.3M20 12a8 8 0 01-14 5.3M18 3v4h-4M6 21v-4h4"/>',
  users: '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0112 0"/><circle cx="17" cy="9" r="2.5"/><path d="M15.5 14.2A5 5 0 0121 19"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  send: '<path d="M4 12l16-8-6 16-2-7z"/>',
  quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 015 0c0 1.5-2.5 2-2.5 3.5M12 17h.01"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1"/><rect x="13" y="4" width="7" height="7" rx="1"/><rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/>',
  chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  book: '<path d="M4 5a2 2 0 012-2h12v16H6a2 2 0 00-2 2z M4 19V5"/>',
  trash: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  strip: '<rect x="7" y="2" width="10" height="20" rx="1"/><path d="M7 8.5h10M7 15h10"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5v.01"/>'
};

const icon = (name) => {
  const span = document.createElement("span");
  span.className = "ico";
  const key = ICON_ALIASES[name] || name;
  span.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${WK_ICONS[key] || LEGACY[name] || ""}</svg>`;
  return span;
};

return { h, toast, icon };
}
export function createConfirm(h, t) {

let counter = 0;

/**
 * A confirm box in the app's own look. The browser's own box looks different in every browser, cannot be styled and keeps the
 * phone's language. Resolves true when confirmed, false on cancel, Escape or a tap outside. A destructive confirm starts with
 * "cancel" focused, so Enter never deletes by accident.
 */
function confirmDialog({ title, text = "", confirmLabel = t("OK"), cancelLabel = t("Batal"), danger = false }) {
  return new Promise((resolve) => {
    const prev = document.activeElement;
    const id = `confirm-${++counter}`;
    const finish = (ok) => {
      document.removeEventListener("keydown", onKey);
      overlay.remove();
      document.body.classList.remove("noscroll");
      prev?.focus?.();
      resolve(ok);
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); finish(false); }
      if (e.key === "Tab") { e.preventDefault(); (document.activeElement === cancel ? ok : cancel).focus(); } // two buttons: keep focus inside
    };
    const cancel = h("button", { class: "btn light", type: "button", onclick: () => finish(false) }, cancelLabel);
    const ok = h("button", { class: `btn primary${danger ? " danger-fill" : ""}`, type: "button", onclick: () => finish(true) }, confirmLabel);
    const overlay = h("div", { class: "confirm-scrim", onclick: (e) => { if (e.target === overlay) finish(false); } },
      h("div", { class: "confirm-box", role: "alertdialog", "aria-modal": "true", "aria-labelledby": `${id}-t`, "aria-describedby": `${id}-d` },
        h("h2", { id: `${id}-t`, class: "serif" }, title),
        text ? h("p", { id: `${id}-d` }, text) : null,
        h("div", { class: "confirm-actions" }, cancel, ok)));
    document.body.append(overlay);
    document.body.classList.add("noscroll");
    document.addEventListener("keydown", onKey);
    (danger ? cancel : ok).focus();
  });
}

return { confirmDialog };
}
export function createControls(h, t) {
// Opt-in redesign components. Use inside .wk-ui; native dialog supplies modal focus/inert behaviour.

let nextId = 0;
const uid = (kind) => `wk-${kind}-${++nextId}`;
const buttonClasses = { primary: "wk-btn-primary", secondary: "wk-btn", quiet: "wk-btn wk-btn-quiet", danger: "wk-btn-danger" };

/** Native button with explicit caller-owned busy state. No action is retried or saved implicitly. */
function uiButton({ label, variant = "secondary", type = "button", onClick, disabled = false, busy = false, busyLabel, id, ariaLabel } = {}) {
  const text = h("span");
  const el = h("button", { type, id, class: buttonClasses[variant] || buttonClasses.secondary, "aria-label": ariaLabel }, text);
  let state = { label, disabled, busy, busyLabel };
  const update = (patch = {}) => {
    state = { ...state, ...patch };
    el.disabled = !!(state.disabled || state.busy);
    el.setAttribute("aria-disabled", String(el.disabled));
    el.setAttribute("aria-busy", String(!!state.busy));
    text.textContent = state.busy && state.busyLabel ? state.busyLabel : state.label || "";
  };
  el.addEventListener("click", (event) => { if (!el.disabled) onClick?.(event); });
  update();
  return Object.assign(el, { update });
}

/** Label/hint/error associations survive validation updates. Value stays on the native control. */
function uiField({ id = uid("field"), label, hint = "", error = "", as = "input", type = "text", value = "", required = false, disabled = false, options = [], onInput, inputProps = {} } = {}) {
  const tag = ["input", "textarea", "select"].includes(as) ? as : "input";
  const input = h(tag, { ...inputProps, id, type: tag === "input" ? type : null, class: "wk-input", required, disabled });
  if (tag === "select") for (const option of options) input.append(h("option", { value: option.value, disabled: option.disabled }, option.label));
  input.value = value;
  const hintNode = h("p", { class: "wk-hint", id: `${id}-hint` }, hint);
  const errorNode = h("p", { class: "wk-error", id: `${id}-error`, "aria-live": "polite" });
  const el = h("div", { class: "wk-field" }, h("label", { for: id }, label), input, hintNode, errorNode);
  const setError = (message = "") => {
    errorNode.textContent = message;
    errorNode.hidden = !message;
    hintNode.hidden = !hint;
    input.setAttribute("aria-invalid", String(!!message));
    const descriptions = [hint && hintNode.id, message && errorNode.id].filter(Boolean);
    if (descriptions.length) input.setAttribute("aria-describedby", descriptions.join(" "));
    else input.removeAttribute("aria-describedby");
    input.setCustomValidity(message);
  };
  input.addEventListener("input", (event) => onInput?.(input.value, event));
  setError(error);
  return { el, input, setError, setDisabled: (on) => { input.disabled = !!on; } };
}

/** Caller supplies factual status; inserted user text is always textContent, never HTML. */
function uiStatus({ title = "", message = "", tone = "info", urgent = false } = {}) {
  const heading = h("strong"), body = h("p");
  const el = h("div", { class: "wk-status", role: urgent ? "alert" : "status", "aria-live": urgent ? "assertive" : "polite", "aria-atomic": "true" }, heading, body);
  const update = (patch = {}) => {
    ({ title, message, tone } = { title, message, tone, ...patch });
    el.dataset.tone = ["info", "ok", "wait", "bad", "muted"].includes(tone) ? tone : "info";
    heading.textContent = title; heading.hidden = !title;
    body.textContent = message; body.hidden = !message;
  };
  update();
  return { el, update };
}

/** Reflects persistence controlled by the caller. Never changes to 'saved' on a timer. */
function uiSaveIndicator({ state = "idle", onRetry } = {}) {
  const message = h("span", { class: "wk-save-message", role: "status", "aria-live": "polite", "aria-atomic": "true" });
  const retry = uiButton({ label: t("Cuba lagi"), onClick: () => onRetry?.() });
  const el = h("div", { class: "wk-save" }, message, retry);
  const update = (next, detail = "") => {
    if (!["idle", "saving", "saved", "error"].includes(next)) throw new TypeError("Unknown save state");
    el.dataset.state = next;
    el.setAttribute("aria-busy", String(next === "saving"));
    message.textContent = detail || t({ idle: "Belum disimpan", saving: "Menyimpan…", saved: "Disimpan", error: "Gagal disimpan. Cuba lagi." }[next]);
    // Move focus before hiding an activated retry button.
    if (next !== "error" && document.activeElement === retry) { message.tabIndex = -1; message.focus(); }
    retry.hidden = next !== "error" || !onRetry;
  };
  update(state);
  return { el, update };
}

/** Native modal: Escape is the safe close action, focus returns to the opener, no global key handler. */
function uiDialog({ title, description = "", content, actions = [], onClose, alert = false } = {}) {
  const titleId = uid("dialog-title"), descriptionId = uid("dialog-description");
  const heading = h("h2", { id: titleId, class: "wk-dialog-title", tabindex: "-1" }, title);
  const closeButton = uiButton({ label: t("Tutup"), variant: "quiet", onClick: () => close("cancel") });
  const el = h("dialog", { class: "wk-ui wk-dialog", role: alert ? "alertdialog" : "dialog", "aria-modal": "true", "aria-labelledby": titleId, "aria-describedby": description ? descriptionId : null },
    h("div", { class: "wk-dialog-head" }, heading, closeButton),
    description ? h("p", { id: descriptionId, class: "wk-dialog-description" }, description) : null,
    content, actions.length ? h("div", { class: "wk-dialog-actions" }, actions) : null);
  let opener = null, active = false, reason = "cancel", disposed = false;
  function finish() {
    if (!active) return;
    active = false;
    if (opener?.isConnected && !opener.disabled && !opener.closest("[inert]")) opener.focus();
    onClose?.(reason);
  }
  function close(value = "cancel") {
    if (!active) return;
    reason = value;
    el.close(value);
    finish();
  }
  el.addEventListener("cancel", (event) => { event.preventDefault(); close("cancel"); });
  el.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const targets = [...el.querySelectorAll('button, [href], input, select, textarea, [tabindex]')]
      .filter((node) => node.tabIndex >= 0 && !node.matches(":disabled") && !node.closest("[hidden], [inert]") && node.getClientRects().length && getComputedStyle(node).visibility !== "hidden");
    const first = targets[0], last = targets.at(-1);
    if (!first) { event.preventDefault(); heading.focus(); }
    else if (event.shiftKey && (document.activeElement === first || !targets.includes(document.activeElement))) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || !targets.includes(document.activeElement))) { event.preventDefault(); first.focus(); }
  });
  // Native form method=dialog also reaches the close lifecycle.
  el.addEventListener("close", () => { if (!el.open) finish(); });
  return {
    el, close,
    open({ initialFocus, returnFocus = document.activeElement } = {}) {
      if (disposed) throw new Error("Dialog disposed");
      if (el.open) return;
      if (!el.isConnected) document.body.append(el);
      opener = returnFocus; reason = "cancel";
      el.showModal(); active = true;
      // A safe action or title precedes destructive actions in the focus order.
      (initialFocus && el.contains(initialFocus) ? initialFocus : closeButton).focus();
    },
    destroy() { close("destroy"); disposed = true; el.remove(); },
  };
}

/** Menu button pattern with roving focus, arrows/Home/End, Escape, outside click and cleanup. */
function uiMenu({ label, items = [] } = {}) {
  const id = uid("menu");
  const trigger = uiButton({ label, onClick: () => list.hidden ? open() : close() });
  trigger.setAttribute("aria-haspopup", "menu"); trigger.setAttribute("aria-expanded", "false"); trigger.setAttribute("aria-controls", id);
  const list = h("div", { id, class: "wk-menu-list", role: "menu", "aria-label": label, hidden: true });
  const el = h("div", { class: "wk-menu" }, trigger, list);
  let disposed = false;
  const buttons = items.map((item) => {
    const button = h("button", { type: "button", class: "wk-menu-item", role: "menuitem", tabindex: "-1", disabled: item.disabled }, item.label);
    button.addEventListener("click", () => { if (button.disabled) return; close(); item.onSelect?.(); });
    list.append(button); return button;
  });
  const available = () => buttons.filter((button) => !button.disabled && !button.hidden);
  const outside = (event) => { if (!el.contains(event.target)) close(false); };
  const fit = () => {
    list.style.transform = "";
    const bounds = list.getBoundingClientRect();
    const shift = Math.max(8 - bounds.left, 0) - Math.max(bounds.right - (innerWidth - 8), 0);
    if (shift) list.style.transform = `translateX(${shift}px)`;
  };
  function open(last = false) {
    if (disposed) return;
    list.hidden = false; trigger.setAttribute("aria-expanded", "true");
    fit();
    const enabled = available(); (last ? enabled.at(-1) : enabled[0])?.focus();
    document.addEventListener("pointerdown", outside);
    window.addEventListener("resize", fit);
  }
  function close(restore = true) {
    if (list.hidden) return;
    list.hidden = true; trigger.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", outside);
    window.removeEventListener("resize", fit);
    if (restore && trigger.isConnected) trigger.focus();
  }
  trigger.addEventListener("keydown", (event) => {
    if (["ArrowDown", "ArrowUp"].includes(event.key)) { event.preventDefault(); open(event.key === "ArrowUp"); }
    if (event.key === "Escape") close();
  });
  list.addEventListener("keydown", (event) => {
    const enabled = available(), index = enabled.indexOf(document.activeElement);
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
    else if (event.key === "Tab") close(); // return to the trigger before the browser's normal Tab traversal
    else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key) && enabled.length) {
      event.preventDefault();
      const next = event.key === "Home" ? 0 : event.key === "End" ? enabled.length - 1 : (index + (event.key === "ArrowUp" ? -1 : 1) + enabled.length) % enabled.length;
      enabled[next].focus();
    }
  });
  el.addEventListener("focusout", (event) => { if (event.relatedTarget && !el.contains(event.relatedTarget)) close(false); });
  return { el, trigger, open, close, destroy() { close(false); disposed = true; el.remove(); } };
}

return { uiButton, uiField, uiStatus, uiSaveIndicator, uiDialog, uiMenu };
}

// Native radios preserve arrow-key navigation. Text is always inserted as text.
export function choiceGroup(h, {label, choices, value, onChange}) {
  const name = "wui-" + (++groupId);
  return h("fieldset", {class:"wui-choices"}, h("legend", {}, label),
    ...choices.map(([id,title,sample]) => h("label", {},
      h("input", {type:"radio",name,value:id,checked:id===value,onchange:()=>onChange(id)}),
      h("span",{},title, sample && h("small",{dir:"auto"},sample)))));
}
let groupId = 0;

export function greetingPicker(h, input, en) {
  const samples = [
    ["general",en?"General":"Umum",en?"Thank you for celebrating with us. Share a memory from today.":"Terima kasih kerana meraikan hari ini bersama kami. Kongsikan kenangan anda di sini."],
    ["islamic",en?"Islamic":"Islamik",en?"Assalamualaikum. Thank you for your prayers and for being here.":"Assalamualaikum. Terima kasih atas doa dan kehadiran anda."],
    ["custom",en?"Write my own":"Tulis sendiri",input.value]
  ];
  let current = "custom";
  return choiceGroup(h,{label:en?"Welcome message":"Ucapan sambutan",choices:samples,value:current,onChange(id){
    samples.find(([k])=>k===current)[2] = input.value;
    current=id;
    input.value=samples.find(([k])=>k===current)[2];
    input.dispatchEvent(new Event("input",{bubbles:true}));
    input.dispatchEvent(new Event("change",{bubbles:true}));
  }});
}

export function scriptPreview(h, names) {
  return h("div",{class:"wui-script",dir:"auto","aria-live":"polite"},
    ...names.filter(Boolean).map(name=>h("bdi",{},name)));
}

export function createCodeInput(h) {

/**
 * A one-time-code input: one box per digit. Typing moves on, Backspace goes back, the arrow keys, Home and End move between boxes,
 * and pasting (or an SMS autofill that fills one box with the whole code) spreads the digits across. Digits only.
 * `onChange(code)` runs on every change; `onComplete(code)` once all boxes are filled.
 */
function otpInput({ id = "otp", label, length = 6, value = "", disabled = false, error = "", onChange, onComplete } = {}) {
  const digits = Array.from({ length }, (_, i) => value[i] || "");
  const cells = digits.map((d, i) => h("input", {
    id: i === 0 ? id : `${id}-${i + 1}`, class: "wk-otp-cell", type: "text", inputmode: "numeric", pattern: "[0-9]*",
    autocomplete: i === 0 ? "one-time-code" : "off", maxlength: i === 0 ? length : 1, value: d, disabled,
    "aria-label": `${label || ""} ${i + 1} / ${length}`.trim(), "data-i": String(i)
  }));
  const errorNode = h("p", { class: "wk-error wk-otp-error", id: `${id}-error`, "aria-live": "polite", hidden: !error }, error);
  const group = h("div", { class: "wk-otp-cells", role: "group", "aria-labelledby": `${id}-label`, "aria-describedby": error ? errorNode.id : null }, ...cells);
  const labelNode = h("p", { class: "wk-otp-label", id: `${id}-label` }, label || "");
  const el = h("div", { class: "wk-field wk-otp" }, labelNode, group, errorNode);
  const code = () => digits.join("");
  const focusCell = (i) => { const c = cells[Math.max(0, Math.min(length - 1, i))]; c.focus(); c.select(); };
  const sync = () => { cells.forEach((c, i) => { c.value = digits[i]; }); onChange?.(code()); if (code().length === length) onComplete?.(code()); };
  // put a run of digits into the boxes from `start`; the focus lands after the last one written
  const fill = (start, text) => {
    const all = String(text).replace(/\D/g, "");
    if (all.length >= length) start = 0; // a whole code always fills from the first box
    const run = all.slice(0, length - start);
    if (!run) return false;
    [...run].forEach((d, k) => { digits[start + k] = d; });
    sync();
    focusCell(Math.min(start + run.length, length - 1));
    return true;
  };
  cells.forEach((cell, i) => {
    cell.addEventListener("input", () => {
      const typed = cell.value.replace(/\D/g, "");
      if (!typed) { digits[i] = ""; sync(); return; }
      // several characters at once: autofill from an SMS, or a paste that arrived as input
      if (typed.length > 1) { digits[i] = ""; fill(i, typed); return; }
      digits[i] = typed; sync(); if (i < length - 1) focusCell(i + 1);
    });
    cell.addEventListener("keydown", (e) => {
      if (e.key === "Backspace") {
        if (digits[i]) { digits[i] = ""; sync(); e.preventDefault(); } else if (i > 0) { digits[i - 1] = ""; sync(); focusCell(i - 1); e.preventDefault(); }
      } else if (e.key === "Delete") { digits[i] = ""; sync(); e.preventDefault(); }
      else if (e.key === "ArrowLeft") { focusCell(i - 1); e.preventDefault(); }
      else if (e.key === "ArrowRight") { focusCell(i + 1); e.preventDefault(); }
      else if (e.key === "Home") { focusCell(0); e.preventDefault(); }
      else if (e.key === "End") { focusCell(length - 1); e.preventDefault(); }
      else if (e.key.length === 1 && !/\d/.test(e.key) && !e.ctrlKey && !e.metaKey) e.preventDefault(); // letters never land in a box
    });
    cell.addEventListener("paste", (e) => { e.preventDefault(); fill(i, e.clipboardData?.getData("text") || ""); });
    cell.addEventListener("focus", () => cell.select());
    // a tap on a box after the first empty one still starts at the first empty box, like a single field would
    cell.addEventListener("pointerdown", () => { const first = digits.findIndex((d) => !d); if (first > -1 && i > first) setTimeout(() => focusCell(first)); });
  });
  return {
    el, input: cells[0], cells,
    get value() { return code(); },
    clear() { digits.fill(""); sync(); },
    setError(message = "") { errorNode.textContent = message; errorNode.hidden = !message; cells.forEach((c) => c.setAttribute("aria-invalid", String(!!message))); },
    setDisabled(on) { cells.forEach((c) => { c.disabled = !!on; }); },
    focus() { focusCell(Math.max(0, digits.findIndex((d) => !d))); }
  };
}

return otpInput;
}

export function sheet(controls, options) {
  const dialog = controls.uiDialog(options);
  dialog.el.classList.add("wui-sheet");
  return dialog;
}

export function codeField(h, props) {
  return h("input", {type:"text", inputmode:"numeric", autocomplete:"one-time-code", maxlength:6, ...props});
}

// Compositions accept app-owned data and callbacks. Persistence belongs to the caller.
export function sessionFields(h, ui, {label, value = {}, onChange}) {
  let current = {...value};
  const fields = [["title","text"],["date","date"],["time","time"],["venue","text"]].map(([key,type]) =>
    ui.uiField({type,label:label[key],value:current[key] || "",onInput:text=>{
      current={...current,[key]:text};
      onChange({...current});
    }}).el);
  return h("fieldset",{class:"wui-panel"},h("legend",{},label.session),...fields);
}

export function checklist(h,{label, items, onChange}) {
  const checks = items.map(item=>h("input",{type:"checkbox",checked:item.checked}));
  const group = h("fieldset",{class:"wui-panel"},h("legend",{},label),
    ...items.map((item,i)=>h("label",{},checks[i]," ",item.label)));
  group.addEventListener("change",()=>onChange(items.filter((item,i)=>checks[i].checked).map(item=>item.id)));
  return group;
}

export function progressMeter(h,label,total) {
  const meter = h("progress",{max:total,value:0,"aria-label":label});
  const output = h("output",{},"0 / "+total);
  return {el:h("div",{},h("p",{},label),meter," ",output),update(value){
    meter.value=value;
    output.textContent=meter.value+" / "+total;
  }};
}
