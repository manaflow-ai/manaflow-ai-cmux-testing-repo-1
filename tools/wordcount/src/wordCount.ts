export function wordCount(s: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const w of s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []) out[w] = (out[w] ?? 0) + 1;
  return out;
}
