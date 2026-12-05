import { describe, it, expect } from "vitest";
import { wordCount } from "./wordCount";
describe("wordCount", () => {
  it("empty", () => expect(wordCount("")).toEqual({}));
  it("whitespace only", () => expect(wordCount("  \n\t ")).toEqual({}));
  it("lowercases", () => expect(wordCount("Hello hello HELLO")).toEqual({ hello: 3 }));
  it("punctuation splits", () => expect(wordCount("a,b.c!a")).toEqual({ a: 2, b: 1, c: 1 }));
  it("digits", () => expect(wordCount("abc123 42 42")).toEqual({ abc123: 1, "42": 2 }));
  it("unicode letters", () => expect(wordCount("Crème crème naïve Ж")).toEqual({ crème: 2, naïve: 1, ж: 1 }));
  it("apostrophe/hyphen split", () => expect(wordCount("don't well-known")).toEqual({ don: 1, t: 1, well: 1, known: 1 }));
});
