import { describe, it, expect } from "vitest";
import { formatTable, displayWidth } from "../src/index";

const f = (lines: string[]) => formatTable(lines.join("\n"));
const j = (lines: string[]) => lines.join("\n");

describe("formatTable", () => {
  it("pads columns to the widest cell", () => {
    expect(f(["|a|bb|", "|-|-|", "|ccc|d|"])).toBe(
      j(["| a   | bb  |", "| --- | --- |", "| ccc | d   |"]));
  });
  it("puts one space inside each pipe", () => {
    expect(f(["|   x   |y|", "|---|---|", "|1|   2|"])).toBe(
      j(["| x   | y   |", "| --- | --- |", "| 1   | 2   |"]));
  });
  it("keeps left alignment :---", () => {
    expect(f(["|name|", "|:-|", "|alphabet|"])).toBe(
      j(["| name     |", "| :------- |", "| alphabet |"]));
  });
  it("keeps center alignment :---:", () => {
    expect(f(["|h|", "|:-:|", "|wide cell|"])).toBe(
      j(["| h         |", "| :-------: |", "| wide cell |"]));
  });
  it("keeps right alignment ---:", () => {
    expect(f(["|n|", "|-:|", "|12345|"])).toBe(
      j(["| n     |", "| ----: |", "| 12345 |"]));
  });
  it("uses at least 3 dashes for narrow columns", () => {
    expect(f(["|a|b|c|", "|-|:-|-:|"])).toBe(
      j(["| a   | b   | c   |", "| --- | :-- | --: |"]));
  });
  it("accepts tables without leading/trailing pipes", () => {
    expect(f(["a | b", "--|--", "1 | 22"])).toBe(
      j(["| a   | b   |", "| --- | --- |", "| 1   | 22  |"]));
  });
  it("keeps escaped pipes inside a cell", () => {
    expect(f(["|a|b|", "|-|-|", "|x \\| y|z|"])).toBe(
      j(["| a      | b   |", "| ------ | --- |", "| x \\| y | z   |"]));
  });
  it("keeps inline code with a pipe as one cell", () => {
    expect(f(["|code|x|", "|-|-|", "|`a|b`|1|"])).toBe(
      j(["| code  | x   |", "| ----- | --- |", "| `a|b` | 1   |"]));
  });
  it("counts CJK characters as 2 columns", () => {
    expect(f(["|漢字|a|", "|-|-|", "|x|b|"])).toBe(
      j(["| 漢字 | a   |", "| ---- | --- |", "| x    | b   |"]));
  });
  it("counts emoji as 2 columns", () => {
    expect(f(["|e|", "|-|", "|🎉🎉|"])).toBe(
      j(["| e    |", "| ---- |", "| 🎉🎉 |"]));
  });
  it("fills short rows with empty cells", () => {
    expect(f(["|a|b|c|", "|-|-|-|", "|1|"])).toBe(
      j(["| a   | b   | c   |", "| --- | --- | --- |", "| 1   |     |     |"]));
  });
  it("keeps extra cells as extra columns", () => {
    expect(f(["|a|b|", "|-|-|", "|1|2|333|"])).toBe(
      j(["| a   | b   |     |", "| --- | --- | --- |", "| 1   | 2   | 333 |"]));
  });
  it("leaves non-table lines unchanged and formats several tables", () => {
    const input = j(["# Title", "", "text | with pipe but no table", "", "|a|", "|-|", "|b|", "", "between",
      "|x|y|", "|:-:|-:|", "|1|2|", "", "end  "]);
    expect(formatTable(input)).toBe(j(["# Title", "", "text | with pipe but no table", "",
      "| a   |", "| --- |", "| b   |", "", "between",
      "| x   | y   |", "| :-: | --: |", "| 1   | 2   |", "", "end  "]));
  });
  it("is idempotent on formatted output", () => {
    const once = f(["|a|b|", "|:-:|-|", "|long value|漢|"]);
    expect(formatTable(once)).toBe(once);
  });
  it("keeps trailing newline and indentation-free text", () => {
    expect(formatTable("|a|\n|-|\n|b|\n")).toBe("| a   |\n| --- |\n| b   |\n");
  });
  it("does not treat a lone header without delimiter row as a table", () => {
    expect(formatTable("|a|b|\n|c|d|")).toBe("|a|b|\n|c|d|");
  });
  it("leaves tables inside fenced code blocks alone", () => {
    const s = "```\n|a|b|\n|-|-|\n```";
    expect(formatTable(s)).toBe(s);
  });
});

describe("displayWidth", () => {
  it("counts ASCII as 1, wide as 2", () => {
    expect(displayWidth("ab")).toBe(2);
    expect(displayWidth("漢字")).toBe(4);
    expect(displayWidth("é")).toBe(1);
    expect(displayWidth("🎉")).toBe(2);
  });
});
