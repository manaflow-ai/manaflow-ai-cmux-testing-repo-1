/** Display width: East Asian wide/fullwidth characters and emoji count as 2. */
export function displayWidth(s: string): number {
  let w = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x20 || (cp >= 0x300 && cp <= 0x36f) || cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f)) continue;
    w += isWide(cp) ? 2 : 1;
  }
  return w;
}

function isWide(cp: number): boolean {
  return (
    (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0x303e) || (cp >= 0x3041 && cp <= 0x33ff) ||
    (cp >= 0x3400 && cp <= 0x4dbf) || (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0xa000 && cp <= 0xa4cf) ||
    (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xfe30 && cp <= 0xfe4f) ||
    (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0xffe0 && cp <= 0xffe6) || (cp >= 0x1f300 && cp <= 0x1f64f) ||
    (cp >= 0x1f900 && cp <= 0x1f9ff) || (cp >= 0x1f680 && cp <= 0x1f6ff) || (cp >= 0x2600 && cp <= 0x26ff && cp !== 0x2610) ||
    (cp >= 0x20000 && cp <= 0x3fffd)
  );
}

/** Split a table row into trimmed cells; \| and pipes inside `code` stay in the cell. */
export function splitRow(line: string): string[] {
  let s = line.trim();
  const cells: string[] = [];
  let cur = "";
  let tick = 0; // length of the open backtick run, 0 = not in code
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\" && i + 1 < s.length) { cur += c + s[i + 1]; i++; continue; }
    if (c === "`") {
      let n = 1;
      while (s[i + n] === "`") n++;
      if (tick === 0) tick = n; else if (tick === n) tick = 0;
      cur += s.slice(i, i + n); i += n - 1; continue;
    }
    if (c === "|" && tick === 0) { cells.push(cur); cur = ""; continue; }
    cur += c;
  }
  cells.push(cur);
  if (s.startsWith("|")) cells.shift();
  if (s.endsWith("|") && !s.endsWith("\\|") && cells.length > 0) cells.pop();
  return cells.map((c) => c.trim());
}

type Align = "none" | "left" | "center" | "right";
const DELIM_CELL = /^:?-+:?$/;

function parseDelimiter(line: string): Align[] | null {
  if (!line.includes("-")) return null;
  const cells = splitRow(line);
  if (cells.length === 0 || !cells.every((c) => DELIM_CELL.test(c))) return null;
  if (!line.includes("|") && cells.length < 2) return null;
  return cells.map((c) => {
    const l = c.startsWith(":"), r = c.endsWith(":");
    return l && r ? "center" : l ? "left" : r ? "right" : "none";
  });
}

function isRowLine(line: string): boolean {
  return line.trim() !== "" && line.includes("|");
}

function pad(s: string, w: number): string {
  return s + " ".repeat(Math.max(0, w - displayWidth(s)));
}

function delimCell(a: Align, w: number): string {
  switch (a) {
    case "left": return ":" + "-".repeat(w - 1);
    case "right": return "-".repeat(w - 1) + ":";
    case "center": return ":" + "-".repeat(w - 2) + ":";
    default: return "-".repeat(w);
  }
}

function renderTable(header: string[], aligns: Align[], body: string[][]): string[] {
  const cols = Math.max(header.length, aligns.length, ...body.map((r) => r.length));
  const fill = (r: string[]) => [...r, ...Array(cols - r.length).fill("")];
  const h = fill(header), b = body.map(fill);
  const al: Align[] = [...aligns, ...Array(cols - aligns.length).fill("none")];
  const widths = Array.from({ length: cols }, (_, i) =>
    Math.max(3, displayWidth(h[i]), ...b.map((r) => displayWidth(r[i]))));
  const line = (cells: string[]) => "| " + cells.map((c, i) => pad(c, widths[i])).join(" | ") + " |";
  return [line(h), line(al.map((a, i) => delimCell(a, widths[i]))), ...b.map(line)];
}

/** Format every GFM table in the text; other lines are returned unchanged. */
export function formatTable(md: string): string {
  const lines = md.split("\n");
  const out: string[] = [];
  let fence: string | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fm = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (fm && fm[1][0] === fence[0] && fm[1].length >= fence.length) fence = null;
      out.push(line); continue;
    }
    if (fm) { fence = fm[1]; out.push(line); continue; }
    const aligns = i + 1 < lines.length && isRowLine(line) ? parseDelimiter(lines[i + 1]) : null;
    const header = aligns ? splitRow(line) : null;
    if (!aligns || !header || header.length !== aligns.length) { out.push(line); continue; }
    const body: string[][] = [];
    let j = i + 2;
    while (j < lines.length && isRowLine(lines[j])) body.push(splitRow(lines[j++]));
    out.push(...renderTable(header, aligns, body));
    i = j - 1;
  }
  return out.join("\n");
}

export function isFormatted(md: string): boolean {
  return formatTable(md) === md;
}
