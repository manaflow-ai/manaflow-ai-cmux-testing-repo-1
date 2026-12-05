import { describe, it, expect } from "vitest";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const cli = fileURLToPath(new URL("../dist/cli.js", import.meta.url));
const run = (input: string, args: string[] = []) =>
  spawnSync(process.execPath, [cli, ...args], { input, encoding: "utf8" });

describe("cli", () => {
  it("formats stdin to stdout with exit 0", () => {
    const r = run("hi\n|a|bb|\n|-|-|\n|1|2|\n");
    expect(r.status).toBe(0);
    expect(r.stdout).toBe("hi\n| a   | bb  |\n| --- | --- |\n| 1   | 2   |\n");
  });
  it("--check exits 1 on unformatted input", () => {
    const r = run("|a|\n|-|\n", ["--check"]);
    expect(r.status).toBe(1);
  });
  it("--check exits 0 on formatted input", () => {
    const r = run("| a   |\n| --- |\n", ["--check"]);
    expect(r.status).toBe(0);
  });
});
