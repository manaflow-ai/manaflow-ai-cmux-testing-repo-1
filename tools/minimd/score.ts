// Prints passing/total per section (used for commit messages and the PR table).
import { readFileSync } from "node:fs";
import { render } from "./src/index.ts";
import { SECTIONS } from "./test/sections.ts";
const spec = JSON.parse(readFileSync("spec.json", "utf8"));
let p = 0, t = 0; const fails: number[] = [];
for (const s of SECTIONS) {
  const ex = spec.filter((e: any) => e.section === s);
  let ok = 0;
  for (const e of ex) { let r = ""; try { r = render(e.markdown); } catch {} if (r === e.html) ok++; else fails.push(e.example); }
  console.log(`| ${s} | ${ex.length} | ${ok} |`); p += ok; t += ex.length;
}
console.log(`TOTAL ${p}/${t}`); if (process.argv[2]) console.log("fails:", fails.join(" "));
