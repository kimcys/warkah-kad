// The month of the wedding as calendar cells, the same way the engine's MonthCalendar.astro builds it: weeks start on Ahad,
// 0 is an empty cell before the 1st. Used by the live preview, whose sample site was built with the sample's own month.
export function monthCells(y, m) {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return [...Array(first).fill(0), ...Array.from({ length: days }, (_, i) => i + 1)];
}

/** Redraws a card's month calendar (.month-cal) for a date, keeping its weekday heads and the design's own marker. */
export function drawMonth(cal, { y, m, d }, label) {
  const grid = cal.querySelector(".cal-grid");
  const key = `${y}-${m}-${d}`;
  if (!grid || cal.dataset.month === key) return;
  const doc = cal.ownerDocument;
  const mark = grid.querySelector(".is-day svg")?.cloneNode(true);
  const heads = [...grid.querySelectorAll(".cal-wd")];
  const cells = monthCells(y, m).map((n) => {
    const cell = doc.createElement("span");
    cell.className = n ? "cal-day" : "cal-blank";
    if (n === d) {
      cell.classList.add("is-day");
      cell.setAttribute("aria-current", "date");
      if (mark) cell.append(mark);
      const b = doc.createElement("b");
      b.textContent = String(n);
      cell.append(b);
    } else {
      cell.setAttribute("aria-hidden", "true");
      if (n) cell.textContent = String(n);
    }
    return cell;
  });
  grid.replaceChildren(...heads, ...cells);
  cal.dataset.month = key;
  if (label) cal.setAttribute("aria-label", label);
}
