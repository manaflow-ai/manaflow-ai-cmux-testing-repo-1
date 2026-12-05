// Inline parsing: code spans, escapes, entities, autolinks, raw HTML, inline links/images,
// hard breaks, and emphasis with the CommonMark delimiter-run algorithm.

const ESCAPABLE = /[!"#$%&'()*+,\-./:;<=>?@[\\\]^_`{|}~]/;
const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", copy: "©", reg: "®", AElig: "Æ",
  Dcaron: "Ď", frac34: "¾", HilbertSpace: "ℋ", DifferentialD: "ⅆ", ClockwiseContourIntegral: "∲",
  ngE: "≧̸", ouml: "ö", auml: "ä", uuml: "ü", eacute: "é", hellip: "…", mdash: "—", ndash: "–",
};

export const escHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const ENTITY = /^&(?:#[xX]([0-9a-fA-F]{1,6})|#([0-9]{1,7})|([A-Za-z][A-Za-z0-9]{1,31}));/;

function decodeEntity(m: RegExpExecArray): string | null {
  if (m[1] || m[2]) {
    let cp = parseInt(m[1] ?? m[2], m[1] ? 16 : 10);
    if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) cp = 0xfffd;
    return String.fromCodePoint(cp);
  }
  return NAMED[m[3]] ?? null;
}

/** Backslash escapes and entities in plain strings (link destinations, titles, info strings). */
export function unescapeString(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\" && ESCAPABLE.test(s[i + 1] ?? "")) { out += s[++i]; continue; }
    if (c === "&") {
      const m = ENTITY.exec(s.slice(i));
      const d = m && decodeEntity(m);
      if (m && d !== null) { out += d; i += m[0].length - 1; continue; }
    }
    out += c;
  }
  return out;
}

type Node =
  | { t: "text"; v: string }
  | { t: "html"; v: string }
  | { t: "delim"; ch: string; n: number; orig: number; canOpen: boolean; canClose: boolean; active: boolean }
  | { t: "open"; tag: string }
  | { t: "close"; tag: string }
  | { t: "bracket"; image: boolean; active: boolean };

const isWS = (c: string | undefined) => c === undefined || /\s/.test(c);
const isPunct = (c: string | undefined) => c !== undefined && /[\p{P}\p{S}]/u.test(c);

const AUTOLINK = /^<([A-Za-z][A-Za-z0-9+.-]{1,31}:[^<>\x00-\x20]*)>/;
const EMAIL = /^<([a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*)>/;
const ATTR = `(?:\\s+[A-Za-z_:][A-Za-z0-9_.:-]*(?:\\s*=\\s*(?:[^"'=<>\`\\x00-\\x20]+|'[^']*'|"[^"]*"))?)`;
const HTML_TAG = new RegExp(
  `^(?:<[A-Za-z][A-Za-z0-9-]*${ATTR}*\\s*/?>|</[A-Za-z][A-Za-z0-9-]*\\s*>|<!-->|<!--->|<!--[\\s\\S]*?-->|<\\?[\\s\\S]*?\\?>|<![A-Za-z][^>]*>|<!\\[CDATA\\[[\\s\\S]*?\\]\\]>)`,
);

const encodeUrl = (s: string) =>
  escHtml(encodeURI(s).replace(/%25([0-9a-fA-F]{2})/g, "%$1"));

export function renderInline(src: string): string {
  const nodes: Node[] = [];
  let text = "";
  const flush = () => { if (text) { nodes.push({ t: "text", v: text }); text = ""; } };
  const brackets: number[] = []; // indexes into nodes of bracket openers
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === "\\") {
      const n = src[i + 1];
      if (n === "\n") { flush(); nodes.push({ t: "html", v: "<br />\n" }); i += 2; while (src[i] === " ") i++; continue; }
      if (n !== undefined && ESCAPABLE.test(n)) { text += escHtml(n); i += 2; continue; }
      text += "\\"; i++; continue;
    }
    if (c === "`") {
      let n = 1; while (src[i + n] === "`") n++;
      const open = "`".repeat(n);
      let j = i + n, found = -1;
      while (j < src.length) {
        const k = src.indexOf(open, j);
        if (k < 0) break;
        let m = open.length; while (src[k + m] === "`") m++;
        if (m === n) { found = k; break; }
        j = k + m;
      }
      if (found < 0) { text += open; i += n; continue; }
      let code = src.slice(i + n, found).replace(/\n/g, " ");
      if (/^ .*[^ ].* $|^ [^ ] $/s.test(code) || (code.length > 2 && code[0] === " " && code[code.length - 1] === " " && code.trim() !== "")) code = code.slice(1, -1);
      flush(); nodes.push({ t: "html", v: `<code>${escHtml(code)}</code>` });
      i = found + n; continue;
    }
    if (c === "&") {
      const m = ENTITY.exec(src.slice(i));
      const d = m && decodeEntity(m);
      if (m && d !== null) { text += escHtml(d); i += m[0].length; continue; }
      text += "&amp;"; i++; continue;
    }
    if (c === "<") {
      const rest = src.slice(i);
      let m = AUTOLINK.exec(rest);
      if (m) { flush(); nodes.push({ t: "html", v: `<a href="${encodeUrl(m[1])}">${escHtml(m[1])}</a>` }); i += m[0].length; continue; }
      m = EMAIL.exec(rest);
      if (m) { flush(); nodes.push({ t: "html", v: `<a href="mailto:${encodeUrl(m[1])}">${escHtml(m[1])}</a>` }); i += m[0].length; continue; }
      m = HTML_TAG.exec(rest);
      if (m) { flush(); nodes.push({ t: "html", v: m[0] }); i += m[0].length; continue; }
      text += "&lt;"; i++; continue;
    }
    if (c === "\n") {
      const hard = /  +$/.test(text);
      text = text.replace(/ +$/, "");
      flush(); nodes.push({ t: "html", v: hard ? "<br />\n" : "\n" });
      i++; while (src[i] === " ") i++;
      continue;
    }
    if (c === "*" || c === "_") {
      let n = 1; while (src[i + n] === c) n++;
      const before = i === 0 ? undefined : src[i - 1];
      const after = src[i + n];
      const lf = !isWS(after) && (!isPunct(after) || isWS(before) || isPunct(before));
      const rf = !isWS(before) && (!isPunct(before) || isWS(after) || isPunct(after));
      const canOpen = c === "*" ? lf : lf && (!rf || isPunct(before));
      const canClose = c === "*" ? rf : rf && (!lf || isPunct(after));
      flush(); nodes.push({ t: "delim", ch: c, n, orig: n, canOpen, canClose, active: true });
      i += n; continue;
    }
    if (c === "[" || (c === "!" && src[i + 1] === "[")) {
      flush(); brackets.push(nodes.length);
      nodes.push({ t: "bracket", image: c === "!", active: true });
      i += c === "!" ? 2 : 1; continue;
    }
    if (c === "]") {
      flush();
      const bi = brackets.pop();
      const op = bi === undefined ? undefined : (nodes[bi] as Extract<Node, { t: "bracket" }>);
      const link = op && op.active ? parseInlineLink(src, i + 1) : null;
      if (!op || !link) {
        if (op) nodes[bi!] = { t: "text", v: op.image ? "![" : "[" };
        text += "]"; i++; continue;
      }
      const inner = nodes.splice(bi! + 1);
      processEmphasis(inner, 0);
      nodes.pop();
      const title = link.title !== undefined ? ` title="${escHtml(link.title)}"` : "";
      if (op.image) {
        const alt = inner.map(plain).join("");
        nodes.push({ t: "html", v: `<img src="${encodeUrl(link.dest)}" alt="${escHtml(alt)}"${title} />` });
      } else {
        nodes.push({ t: "html", v: `<a href="${encodeUrl(link.dest)}"${title}>${inner.map(toHtml).join("")}</a>` });
        for (const b of brackets) (nodes[b] as Extract<Node, { t: "bracket" }>).active = false;
      }
      i = link.end; continue;
    }
    text += c === '"' ? "&quot;" : c === ">" ? "&gt;" : c; i++;
  }
  flush();
  processEmphasis(nodes, 0);
  return nodes.map(toHtml).join("");
}

function plain(n: Node): string {
  switch (n.t) {
    case "text": return n.v;
    case "html": return n.v.replace(/<[^>]*>/g, "");
    case "delim": return n.ch.repeat(n.n);
    case "bracket": return n.image ? "![" : "[";
    default: return "";
  }
}

function toHtml(n: Node): string {
  switch (n.t) {
    case "text": case "html": return n.v;
    case "delim": return n.ch.repeat(n.n);
    case "open": return `<${n.tag}>`;
    case "close": return `</${n.tag}>`;
    case "bracket": return n.image ? "![" : "[";
  }
}

function parseInlineLink(s: string, i: number): { dest: string; title?: string; end: number } | null {
  if (s[i] !== "(") return null;
  i++;
  const ws = () => { while (i < s.length && /[ \t\n]/.test(s[i])) i++; };
  ws();
  let dest = "";
  if (s[i] === "<") {
    let j = i + 1;
    while (j < s.length && s[j] !== ">" && s[j] !== "<" && s[j] !== "\n") { if (s[j] === "\\") j++; j++; }
    if (s[j] !== ">") return null;
    dest = s.slice(i + 1, j); i = j + 1;
  } else {
    let depth = 0, j = i;
    while (j < s.length) {
      const c = s[j];
      if (c === "\\" && ESCAPABLE.test(s[j + 1] ?? "")) { j += 2; continue; }
      if (c === "(") depth++;
      else if (c === ")") { if (depth === 0) break; depth--; }
      else if (/[\x00-\x20]/.test(c)) break;
      j++;
    }
    if (depth !== 0) return null;
    dest = s.slice(i, j); i = j;
  }
  const beforeWs = i;
  ws();
  let title: string | undefined;
  const q = s[i];
  if (i > beforeWs && (q === '"' || q === "'" || q === "(")) {
    const close = q === "(" ? ")" : q;
    let j = i + 1;
    while (j < s.length && s[j] !== close) { if (s[j] === "\\") j++; j++; }
    if (j >= s.length) return null;
    title = unescapeString(s.slice(i + 1, j)); i = j + 1; ws();
  }
  if (s[i] !== ")") return null;
  return { dest: unescapeString(dest), title, end: i + 1 };
}

type Delim = Extract<Node, { t: "delim" }>;

function processEmphasis(nodes: Node[], bottom: number) {
  const openersBottom: Record<string, number> = {};
  let ci = bottom;
  while (ci < nodes.length) {
    const closer = nodes[ci];
    if (closer.t !== "delim" || !closer.canClose) { ci++; continue; }
    const key = closer.ch + (closer.canOpen ? "1" : "0") + (closer.orig % 3);
    const floor = Math.max(bottom, openersBottom[key] ?? bottom);
    let oi = ci - 1, found = -1;
    for (; oi >= floor; oi--) {
      const o = nodes[oi];
      if (o.t === "delim" && o.ch === closer.ch && o.canOpen && o.n > 0) {
        const odd = (o.canClose || closer.canOpen) && (o.orig + closer.orig) % 3 === 0 && !(o.orig % 3 === 0 && closer.orig % 3 === 0);
        if (!odd) { found = oi; break; }
      }
    }
    if (found < 0) {
      openersBottom[key] = ci;
      if (!closer.canOpen) closer.canClose = false;
      ci++; continue;
    }
    const opener = nodes[found] as Delim;
    const use = opener.n >= 2 && closer.n >= 2 ? 2 : 1;
    const tag = use === 2 ? "strong" : "em";
    opener.n -= use; closer.n -= use;
    // remove delimiters between opener and closer from consideration
    for (let k = found + 1; k < ci; k++) {
      const m = nodes[k];
      if (m.t === "delim") { nodes[k] = { t: "text", v: m.ch.repeat(m.n) }; }
    }
    nodes.splice(ci, 0, { t: "close", tag });
    nodes.splice(found + 1, 0, { t: "open", tag });
    ci += 2; // closer shifted by the two inserted nodes
    if (opener.n === 0) { nodes.splice(found, 1); ci--; }
    if (closer.n === 0) { nodes.splice(ci, 1); }
  }
}
