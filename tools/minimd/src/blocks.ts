// Block structure: a line-by-line parser that keeps a stack of open blocks.
import { renderInline } from "./inline.ts";

type Kind = "document" | "blockquote" | "list" | "item" | "paragraph" | "heading" | "hr" | "code" | "fence";

export interface Block {
  kind: Kind;
  parent: Block | null;
  children: Block[];
  open: boolean;
  lines: string[];
  lastLineBlank: boolean;
  startLine: number;
  level?: number;
  info?: string;
  fenceChar?: string;
  fenceLen?: number;
  fenceOffset?: number;
  ordered?: boolean;
  bullet?: string;
  start?: number;
  tight?: boolean;
  markerOffset?: number;
  padding?: number;
}

function mk(kind: Kind, parent: Block | null, line: number): Block {
  return { kind, parent, children: [], open: true, lines: [], lastLineBlank: false, startLine: line };
}

const isSpTab = (c: string | undefined) => c === " " || c === "\t";

class Parser {
  doc = mk("document", null, 0);
  tip: Block = this.doc;
  line = "";
  lineNo = 0;
  offset = 0;
  column = 0;
  partialTab = false;
  nn = 0; // index of next non-space char
  nnCol = 0;
  indent = 0;
  blank = false;
  oldTip: Block = this.doc;
  lastMatched: Block = this.doc;
  unmatchedClosed = true;

  findNN() {
    let i = this.offset, col = this.column;
    while (i < this.line.length) {
      const c = this.line[i];
      if (c === " ") col++;
      else if (c === "\t") col += 4 - (col % 4);
      else break;
      i++;
    }
    this.nn = i;
    this.nnCol = col;
    this.indent = col - this.column;
    this.blank = i >= this.line.length;
  }

  advance(n: number, columns: boolean) {
    while (n > 0 && this.offset < this.line.length) {
      const c = this.line[this.offset];
      if (c === "\t") {
        const toTab = 4 - (this.column % 4);
        if (columns) {
          this.partialTab = toTab > n;
          const step = Math.min(n, toTab);
          this.column += step;
          if (!this.partialTab) this.offset++;
          n -= step;
        } else {
          this.partialTab = false;
          this.column += toTab;
          this.offset++;
          n--;
        }
      } else {
        this.partialTab = false;
        this.offset++;
        this.column++;
        n--;
      }
    }
  }

  toNN() {
    this.offset = this.nn;
    this.column = this.nnCol;
    this.partialTab = false;
  }

  rest(): string {
    let s = "";
    let off = this.offset;
    if (this.partialTab) {
      off++;
      s = " ".repeat(4 - (this.column % 4));
    }
    return s + this.line.slice(off);
  }

  add(kind: Kind): Block {
    while (!canContain(this.tip.kind, kind)) this.finalize(this.tip);
    const b = mk(kind, this.tip, this.lineNo);
    this.tip.children.push(b);
    this.tip = b;
    return b;
  }

  closeUnmatched() {
    if (this.unmatchedClosed) return;
    while (this.oldTip !== this.lastMatched) {
      const p = this.oldTip.parent!;
      this.finalize(this.oldTip);
      this.oldTip = p;
    }
    this.unmatchedClosed = true;
  }

  finalize(b: Block) {
    const parent = b.parent;
    b.open = false;
    if (b.kind === "code") {
      while (b.lines.length && b.lines[b.lines.length - 1].trim() === "") b.lines.pop();
    } else if (b.kind === "list") {
      b.tight = !isLoose(b);
    }
    this.tip = parent ?? this.doc;
  }

  // 0 = no match, 1 = matched, 2 = matched and the line is fully consumed
  cont(b: Block): number {
    switch (b.kind) {
      case "blockquote":
        if (!this.blank && this.indent <= 3 && this.line[this.nn] === ">") {
          this.toNN();
          this.advance(1, false);
          if (isSpTab(this.line[this.offset])) this.advance(1, true);
          return 1;
        }
        return 0;
      case "item":
        if (this.blank) {
          if (b.children.length === 0) return 0;
          this.toNN();
          return 1;
        }
        if (this.indent >= b.markerOffset! + b.padding!) {
          this.advance(b.markerOffset! + b.padding!, true);
          return 1;
        }
        return 0;
      case "code":
        if (this.indent >= 4) { this.advance(4, true); return 1; }
        if (this.blank) { this.toNN(); return 1; }
        return 0;
      case "fence": {
        const m = this.indent <= 3 ? /^(`{3,}|~{3,})[ \t]*$/.exec(this.line.slice(this.nn)) : null;
        if (m && m[1][0] === b.fenceChar && m[1].length >= b.fenceLen!) {
          this.finalize(b);
          return 2;
        }
        let i = b.fenceOffset!;
        while (i > 0 && isSpTab(this.line[this.offset])) { this.advance(1, true); i--; }
        return 1;
      }
      case "paragraph":
        return this.blank ? 0 : 1;
      case "heading":
      case "hr":
        return 0;
      default:
        return 1;
    }
  }

  // block starts: 0 none, 1 container, 2 leaf
  tryStart(container: Block): number {
    const s = this.line.slice(this.nn);
    const para = container.kind === "paragraph";
    if (this.indent >= 4) {
      if (!para && this.tip.kind !== "paragraph" && !this.blank) {
        this.advance(4, true);
        this.closeUnmatched();
        this.add("code");
        return 2;
      }
      return 0;
    }
    if (s[0] === ">") {
      this.toNN();
      this.advance(1, false);
      if (isSpTab(this.line[this.offset])) this.advance(1, true);
      this.closeUnmatched();
      this.add("blockquote");
      return 1;
    }
    let m = /^#{1,6}(?=[ \t]|$)/.exec(s);
    if (m) {
      this.closeUnmatched();
      const h = this.add("heading");
      h.level = m[0].length;
      let text = s.slice(m[0].length);
      text = text.replace(/^[ \t]*#+[ \t]*$/, "").replace(/[ \t]+#+[ \t]*$/, "");
      h.lines = [text.trim()];
      this.offset = this.line.length;
      return 2;
    }
    m = /^(`{3,}(?=[^`]*$)|~{3,})(.*)$/.exec(s);
    if (m) {
      this.closeUnmatched();
      const f = this.add("fence");
      f.fenceChar = m[1][0];
      f.fenceLen = m[1].length;
      f.fenceOffset = this.indent;
      f.info = m[2].trim();
      this.offset = this.line.length;
      return 2;
    }
    if (para && /^(?:=+|-+)[ \t]*$/.test(s)) {
      this.closeUnmatched();
      container.kind = "heading";
      container.level = s[0] === "=" ? 1 : 2;
      container.lines = [container.lines.join("\n").trim()];
      this.offset = this.line.length;
      return 2;
    }
    if (/^(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/.test(s)) {
      this.closeUnmatched();
      this.add("hr");
      this.offset = this.line.length;
      return 2;
    }
    m = /^(?:([*+-])|(\d{1,9})([.)]))(?=[ \t]|$)/.exec(s);
    if (m && (container.kind !== "paragraph" || ((!m[2] || m[2] === "1") && s.slice(m[0].length).trim() !== ""))) {
      const markerOffset = this.indent;
      this.toNN();
      this.advance(m[0].length, true);
      const startCol = this.column, startOff = this.offset, startPartial = this.partialTab;
      while (this.column - startCol < 5 && isSpTab(this.line[this.offset])) this.advance(1, true);
      const blankItem = this.offset >= this.line.length;
      const spaces = this.column - startCol;
      let padding: number;
      if (spaces >= 5 || spaces < 1 || blankItem) {
        padding = m[0].length + 1;
        this.column = startCol; this.offset = startOff; this.partialTab = startPartial;
        if (isSpTab(this.line[this.offset])) this.advance(1, true);
      } else {
        padding = m[0].length + spaces;
      }
      this.closeUnmatched();
      const ordered = !!m[2];
      const bullet = ordered ? m[3] : m[1];
      let t = this.tip;
      while (t.kind === "paragraph" || t.kind === "code" || t.kind === "fence" || t.kind === "heading" || t.kind === "hr") {
        this.finalize(t); t = this.tip;
      }
      if (t.kind === "list" && (t.ordered !== ordered || t.bullet !== bullet)) { this.finalize(t); t = this.tip; }
      if (t.kind !== "list") {
        const l = this.add("list");
        l.ordered = ordered; l.bullet = bullet; l.start = ordered ? parseInt(m[2], 10) : undefined;
      }
      const it = this.add("item");
      it.markerOffset = markerOffset;
      it.padding = padding;
      return 1;
    }
    return 0;
  }

  processLine(line: string) {
    this.line = line.includes("\0") ? line.replace(/\0/g, "\uFFFD") : line;
    this.lineNo++;
    this.offset = 0; this.column = 0; this.partialTab = false;
    this.oldTip = this.tip;
    let container = this.doc;
    let allMatched = true;
    for (;;) {
      const last = container.children[container.children.length - 1];
      if (!last || !last.open) break;
      this.findNN();
      const r = this.cont(last);
      if (r === 2) return;
      if (r === 0) { allMatched = false; break; }
      container = last;
    }
    this.lastMatched = container;
    this.unmatchedClosed = !allMatched ? false : true;
    if (allMatched) this.unmatchedClosed = true;
    // when not all matched, `container` is the deepest that matched; tip may be deeper
    if (!allMatched) this.unmatchedClosed = false;

    let startedSomething = false;
    if (container.kind !== "code" && container.kind !== "fence") {
      for (;;) {
        this.findNN();
        if (container.kind === "code" || container.kind === "fence") break;
        const r = this.tryStart(container);
        if (r === 0) { break; }
        startedSomething = true;
        container = this.tip;
        if (r === 2) break;
      }
    }

    if (!startedSomething && !this.unmatchedClosed && !this.blank && this.tip.kind === "paragraph") {
      // lazy paragraph continuation
      this.findNN();
      this.tip.lines.push(this.line.slice(this.nn));
      return;
    }
    this.closeUnmatched();
    if (startedSomething && (container.kind === "heading" || container.kind === "hr")) {
      this.markBlank(container);
      return;
    }
    this.findNN();
    this.markBlank(container);
    if (container.kind === "fence") {
      if (startedSomething) return;
      container.lines.push(this.rest());
    } else if (container.kind === "code") {
      container.lines.push(this.rest());
    } else if (container.kind === "paragraph") {
      container.lines.push(this.line.slice(this.nn));
    } else if (!this.blank) {
      const p = this.add("paragraph");
      p.lines.push(this.line.slice(this.nn));
    }
  }

  markBlank(container: Block) {
    const lastLineBlank = this.blank && !(container.kind === "blockquote" || container.kind === "fence" ||
      (container.kind === "item" && container.children.length === 0 && container.startLine === this.lineNo));
    container.lastLineBlank = lastLineBlank;
    const lastChild = container.children[container.children.length - 1];
    if (this.blank && lastChild) lastChild.lastLineBlank = true;
    let p = container.parent;
    while (p) { p.lastLineBlank = false; p = p.parent; }
  }

  parse(md: string): Block {
    const lines = md.split(/\r\n|\r|\n/);
    if (md.endsWith("\n") || md.endsWith("\r")) lines.pop();
    for (const l of lines) this.processLine(l);
    while (this.tip !== this.doc) this.finalize(this.tip);
    this.finalize(this.doc);
    return this.doc;
  }
}

function canContain(parent: Kind, child: Kind): boolean {
  if (parent === "document" || parent === "blockquote" || parent === "item") return child !== "item";
  if (parent === "list") return child === "item";
  return false;
}

function endsWithBlank(b: Block | undefined): boolean {
  while (b) {
    if (b.lastLineBlank) return true;
    if (b.kind === "list" || b.kind === "item") b = b.children[b.children.length - 1];
    else return false;
  }
  return false;
}

function isLoose(list: Block): boolean {
  const items = list.children;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (i < items.length - 1 && endsWithBlank(it)) return true;
    for (let j = 0; j < it.children.length - 1; j++) if (endsWithBlank(it.children[j])) return true;
  }
  return false;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderBlocks(doc: Block, infoText: (s: string) => string): string {
  let out = "";
  const cr = () => { if (out !== "" && !out.endsWith("\n")) out += "\n"; };
  const walk = (b: Block, tight: boolean) => {
    switch (b.kind) {
      case "document": b.children.forEach((c) => walk(c, false)); break;
      case "blockquote":
        cr(); out += "<blockquote>"; cr();
        b.children.forEach((c) => walk(c, false));
        cr(); out += "</blockquote>"; cr();
        break;
      case "list": {
        const tag = b.ordered ? "ol" : "ul";
        cr();
        out += b.ordered && b.start !== 1 ? `<ol start="${b.start}">` : `<${tag}>`;
        cr();
        b.children.forEach((c) => walk(c, b.tight!));
        cr(); out += `</${tag}>`; cr();
        break;
      }
      case "item":
        cr(); out += "<li>";
        b.children.forEach((c) => walk(c, tight));
        out += "</li>"; cr();
        break;
      case "paragraph": {
        const text = renderInline(b.lines.join("\n").trim());
        if (tight) out += text;
        else { cr(); out += `<p>${text}</p>`; cr(); }
        break;
      }
      case "heading":
        cr(); out += `<h${b.level}>${renderInline(b.lines.join("\n").trim())}</h${b.level}>`; cr();
        break;
      case "hr": cr(); out += "<hr />"; cr(); break;
      case "code":
      case "fence": {
        cr();
        const body = b.lines.length ? b.lines.join("\n") + "\n" : "";
        const lang = b.info ? infoText(b.info).split(/[ \t]+/)[0] : "";
        out += `<pre><code${lang ? ` class="language-${esc(lang)}"` : ""}>${esc(body)}</code></pre>`;
        cr();
        break;
      }
    }
  };
  walk(doc, false);
  return out;
}

export function parseBlocks(md: string): Block {
  return new Parser().parse(md);
}
