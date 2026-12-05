import { parseBlocks, renderBlocks } from "./blocks.ts";
import { unescapeString } from "./inline.ts";

/** Render CommonMark (a subset: no HTML blocks, no link reference definitions) to HTML. */
export function render(md: string): string {
  return renderBlocks(parseBlocks(md), unescapeString);
}
