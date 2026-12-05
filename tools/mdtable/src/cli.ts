#!/usr/bin/env node
import { formatTable } from "./index.js";

const chunks: Buffer[] = [];
process.stdin.on("data", (c: Buffer) => chunks.push(c));
process.stdin.on("end", () => {
  const input = Buffer.concat(chunks).toString("utf8");
  const output = formatTable(input);
  if (process.argv.includes("--check")) {
    if (output !== input) { process.stderr.write("mdtable: input is not formatted\n"); process.exit(1); }
    process.exit(0);
  }
  process.stdout.write(output);
});
