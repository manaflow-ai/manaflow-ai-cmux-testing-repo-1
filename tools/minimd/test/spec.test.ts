import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { render } from "../src/index";
import { SECTIONS } from "./sections";

type Ex = { markdown: string; html: string; example: number; section: string };
const spec: Ex[] = JSON.parse(readFileSync(new URL("../spec.json", import.meta.url), "utf8"));

for (const section of SECTIONS) {
  describe(section, () => {
    for (const ex of spec.filter((e) => e.section === section)) {
      it(`example ${ex.example}`, () => expect(render(ex.markdown)).toBe(ex.html));
    }
  });
}
