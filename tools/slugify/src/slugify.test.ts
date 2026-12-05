import { describe, it, expect } from "vitest";
import { slugify } from "./slugify";
describe("slugify", () => {
  it("lowercases and joins words", () => expect(slugify("Hello World")).toBe("hello-world"));
  it("trims leading/trailing dashes", () => expect(slugify("  --Hi there!-- ")).toBe("hi-there"));
  it("collapses punctuation runs", () => expect(slugify("a,,, b___c")).toBe("a-b-c"));
  it("keeps digits", () => expect(slugify("Version 2 0")).toBe("version-2-0"));
  it("strips accents to ASCII", () => expect(slugify("Crème Brûlée")).toBe("creme-brulee"));
  it("returns empty for symbols only", () => expect(slugify("!!!")).toBe(""));
});
