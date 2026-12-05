import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
const types = { ".html": "text/html", ".js": "text/javascript" };
const port = Number(process.env.PORT || 4173);
createServer(async (req, res) => {
  const p = normalize(new URL(req.url, "http://x").pathname).replace(/^(\.\.[/\\])+/, "");
  try {
    const body = await readFile(join(root, p === "/" ? "index.html" : p));
    res.writeHead(200, { "content-type": types[extname(p) || ".html"] ?? "text/plain" }).end(body);
  } catch { res.writeHead(404).end("not found"); }
}).listen(port, "127.0.0.1", () => console.log(`serving ${root} on ${port}`));
