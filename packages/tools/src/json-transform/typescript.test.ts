import { describe, expect, it } from "vitest"
import { inferJsonType, inferTypeScript, safeTypeName } from "./typescript.ts"

describe("inferTypeScript", () => {
  it("infers a root interface with primitives, arrays and nested objects", () => {
    expect(
      inferTypeScript(
        {
          id: 1,
          name: "Ada",
          active: true,
          tags: ["math", "logic"],
          profile: { city: "London", score: 98 },
          note: null,
        },
        "Person",
      ),
    ).toBe(
      [
        "export interface Person {",
        "  id: number",
        "  name: string",
        "  active: boolean",
        "  tags: Array<string>",
        "  profile: {",
        "    city: string",
        "    score: number",
        "  }",
        "  note: null",
        "}",
      ].join("\n"),
    )
  })

  it("merges array objects and marks missing fields optional", () => {
    const result = inferTypeScript(
      {
        items: [
          { id: 1, name: "Ada", tags: ["math"], profile: { city: "London", score: 98 } },
          { id: 2, name: "Grace", tags: [], profile: { city: "New York" }, team: "Compiler" },
        ],
      },
      "Root",
    )
    expect(result).toBe(
      [
        "export interface Root {",
        "  items: Array<{",
        "    id: number",
        "    name: string",
        "    tags: Array<string>",
        "    profile: {",
        "      city: string",
        "      score?: number",
        "    }",
        "    team?: string",
        "  }>",
        "}",
      ].join("\n"),
    )
    expect(inferTypeScript({ items: [{ a: 1 }, { a: "one" }] }, "Root")).toContain(
      "a: number | string",
    )
  })

  it("uses unknown for empty arrays and Record<string, never> for empty objects", () => {
    expect(inferTypeScript({ list: [], record: {} }, "Root")).toBe(
      [
        "export interface Root {",
        "  list: Array<unknown>",
        "  record: Record<string, never>",
        "}",
      ].join("\n"),
    )
    expect(inferTypeScript([], "Root")).toBe("export type Root = Array<unknown>")
    expect(inferTypeScript({}, "Root")).toBe("export type Root = Record<string, never>")
  })

  it("emits a type alias for root arrays and scalars", () => {
    expect(inferTypeScript([1, 2, 3], "Scores")).toBe("export type Scores = Array<number>")
    expect(inferTypeScript("text", "TextValue")).toBe("export type TextValue = string")
    expect(inferTypeScript(null, "Nothing")).toBe("export type Nothing = null")
    expect(inferTypeScript(3, "Count")).toBe("export type Count = number")
  })

  it("quotes property names that are not identifiers and keeps __proto__ data", () => {
    const source: unknown = JSON.parse(
      '{"first-name":"Ada","a.b":1,"2fa":true,"__proto__":{"polluted":true}}',
    )
    const result = inferTypeScript(source, "Root")
    expect(result).toContain('"first-name": string')
    expect(result).toContain('"a.b": number')
    expect(result).toContain('"2fa": boolean')
    expect(result).toContain("__proto__: {")
    expect(result).toContain("polluted: boolean")
  })

  it("is deterministic and does not mutate the sample", () => {
    const source = { z: 1, a: ["x", "y"], nested: { b: true } }
    const before = JSON.stringify(source)
    expect(inferTypeScript(source, "Root")).toBe(inferTypeScript(source, "Root"))
    expect(JSON.stringify(source)).toBe(before)
  })
})

describe("safeTypeName", () => {
  it("keeps a valid identifier unchanged", () => {
    expect(safeTypeName("Root")).toEqual({ name: "Root", changed: false })
    expect(safeTypeName("userProfile")).toEqual({ name: "userProfile", changed: false })
    expect(safeTypeName("  $Root_2  ")).toEqual({ name: "$Root_2", changed: false })
  })

  it("turns invalid names into safe identifiers", () => {
    expect(safeTypeName("my type")).toEqual({ name: "MyType", changed: true })
    expect(safeTypeName("my-type")).toEqual({ name: "MyType", changed: true })
    expect(safeTypeName("123 types")).toEqual({ name: "Type123Types", changed: true })
    expect(safeTypeName("class")).toEqual({ name: "Class", changed: true })
    expect(safeTypeName("")).toEqual({ name: "Root", changed: true })
    expect(safeTypeName("---")).toEqual({ name: "Root", changed: true })
    expect(safeTypeName("café type")).toEqual({ name: "CaféType", changed: true })
  })
})

describe("inferJsonType", () => {
  it("models object unions and optional fields explicitly", () => {
    const inferred = inferJsonType([{ a: 1 }, { b: "x" }])
    expect(inferred).toEqual({
      kind: "array",
      element: {
        kind: "object",
        fields: [
          { key: "a", type: { kind: "primitive", name: "number" }, optional: true },
          { key: "b", type: { kind: "primitive", name: "string" }, optional: true },
        ],
      },
    })
  })

  it("unions differing primitive values", () => {
    expect(inferJsonType([1, "one", null])).toEqual({
      kind: "array",
      element: {
        kind: "union",
        members: [
          { kind: "primitive", name: "number" },
          { kind: "primitive", name: "string" },
          { kind: "primitive", name: "null" },
        ],
      },
    })
  })
})
