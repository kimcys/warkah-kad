// Prints the latest sign-in code from the local Worker's log (the local Worker prints codes instead of emailing them when EMAIL_MODE=fake).
//   node scripts/last-code.mjs [log file]      default: api/.dev.log
import { readFileSync } from "node:fs";
const file = process.argv[2] || new URL("../api/.dev.log", import.meta.url).pathname;
const hits = [...readFileSync(file, "utf8").matchAll(/Kod log masuk Warkah Kad: (\d{6})/g)];
console.log(hits.length ? hits[hits.length - 1][1] : "No code in the log yet: ask for one on the sign-in page first.");
