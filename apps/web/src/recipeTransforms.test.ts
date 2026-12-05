import { describe, expect, it } from "vitest"
import {
  applyTransform,
  defaultTransformOptions,
  isTransformOperation,
} from "./recipeTransforms.ts"

describe("recipe transforms", () => {
  it("trims only the edges", () => {
    expect(applyTransform({ operation: "trim" }, "  hello\nworld  ")).toBe("hello\nworld")
  })

  it("changes case without touching punctuation", () => {
    expect(applyTransform({ operation: "uppercase" }, "Hello, world!")).toBe("HELLO, WORLD!")
    expect(applyTransform({ operation: "lowercase" }, "Hello, WORLD!")).toBe("hello, world!")
  })

  it("collapses runs of spaces and tabs", () => {
    expect(applyTransform({ operation: "collapse-spaces" }, "one \t  two\nthree")).toBe(
      "one two\nthree",
    )
  })

  it("removes blank lines and duplicate lines", () => {
    expect(applyTransform({ operation: "remove-blank-lines" }, "a\n\n b \n\t\nc")).toBe("a\n b \nc")
    expect(applyTransform({ operation: "dedupe-lines" }, "b\na\nb\nc\na")).toBe("b\na\nc")
  })

  it("sorts lines alphabetically", () => {
    expect(applyTransform({ operation: "sort-lines" }, "gamma\nalpha\nbeta")).toBe(
      "alpha\nbeta\ngamma",
    )
  })

  it("replaces literal text and ignores an empty search", () => {
    expect(applyTransform({ operation: "replace", find: "cat", replace: "dog" }, "cat cat")).toBe(
      "dog dog",
    )
    expect(applyTransform({ operation: "replace", find: ".", replace: "!" }, "a.b")).toBe("a!b")
    expect(applyTransform({ operation: "replace", find: "", replace: "x" }, "abc")).toBe("abc")
  })

  it("falls back to trim for an unknown operation", () => {
    expect(applyTransform({ operation: "not-real" }, "  text  ")).toBe("text")
    expect(isTransformOperation("not-real")).toBe(false)
    expect(isTransformOperation("replace")).toBe(true)
  })

  it("builds replace options with search fields", () => {
    expect(defaultTransformOptions("replace")).toEqual({
      operation: "replace",
      find: "",
      replace: "",
    })
    expect(defaultTransformOptions("uppercase")).toEqual({ operation: "uppercase" })
  })
})
