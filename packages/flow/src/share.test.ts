import { describe, expect, it } from "vitest"
import { gzipSync } from "fflate"
import type { LegacyRecipe, Recipe } from "./recipe.ts"
import { decodeShare, encodeShare } from "./share.ts"

const recipe = (): Recipe => ({
  schema: 2,
  id: "secret-id",
  name: "Shared recipe",
  description: "A chain",
  steps: [
    {
      id: "s1",
      tool: "json-format",
      impl: "json",
      v: 2,
      values: { input: '{"private":true}', indent: "2" },
      ask: ["indent"],
    },
  ],
  output: { naming: "{name}.{ext}", deliver: "auto" },
  origin: "user",
  createdAt: 1,
  updatedAt: 2,
})

const toBase64Url = (bytes: Uint8Array): string => {
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/u, "")
}

const v1Payload = JSON.stringify({
  name: "Old share",
  createdAt: 7,
  steps: [
    {
      kind: "transform",
      toolSlug: "",
      options: { operation: "uppercase" },
    },
    { kind: "output", toolSlug: "", options: { filename: "old.txt" } },
  ],
})

describe("share codec", () => {
  it("round-trips r2 and omits recipe identity and timestamps", () => {
    const value = encodeShare(recipe())
    expect(value.startsWith("r2.")).toBe(true)
    const decoded = decodeShare(value)
    expect(decoded?.format).toBe("r2")
    if (decoded?.format !== "r2") throw new Error("not an r2 recipe")
    const shared = decoded.recipe as Recipe
    expect(shared.id).not.toBe("secret-id")
    expect(shared).toMatchObject({
      schema: 2,
      name: "Shared recipe",
      origin: "shared",
      output: { naming: "{name}.{ext}", deliver: "auto" },
    })
    expect(shared.steps[0]?.values).toEqual({
      input: '{"private":true}',
      indent: "2",
    })
  })

  it("omits private text and list fields unless asked to include them", () => {
    const withoutText = decodeShare(
      encodeShare(recipe(), {
        privateFields: (step) => Object.keys(step.values).filter((key) => key === "input"),
      }),
    )
    expect(withoutText?.format).toBe("r2")
    if (withoutText?.format !== "r2") {
      throw new Error("not an r2 recipe")
    }
    expect((withoutText.recipe as Recipe).steps[0]?.values).toEqual({ indent: "2" })

    const withText = decodeShare(
      encodeShare(recipe(), {
        includeTextValues: true,
        privateFields: () => ["input"],
      }),
    )
    if (withText?.format !== "r2") {
      throw new Error("not an r2 recipe")
    }
    expect((withText.recipe as Recipe).steps[0]?.values).toEqual({
      input: '{"private":true}',
      indent: "2",
    })
  })

  it("omits secret fields even when text values are included", () => {
    const withSecret: Recipe = {
      ...recipe(),
      steps: [
        {
          ...recipe().steps[0]!,
          values: {
            ...recipe().steps[0]!.values,
            userPassword: "hunter2",
          },
        },
      ],
    }
    const decoded = decodeShare(
      encodeShare(withSecret, {
        includeTextValues: true,
        privateFields: () => [],
        secretFields: (step) =>
          Object.keys(step.values).filter((key) => key === "userPassword"),
      }),
    )
    if (decoded?.format !== "r2") throw new Error("not an r2 recipe")
    expect((decoded.recipe as Recipe).steps[0]?.values).toEqual({
      input: '{"private":true}',
      indent: "2",
    })
    expect(JSON.stringify(decoded.recipe)).not.toContain("hunter2")
  })

  it("decodes a v1 gz. link forever", () => {
    const value = `gz.${toBase64Url(gzipSync(new TextEncoder().encode(v1Payload)))}`
    const decoded = decodeShare(value)
    expect(decoded?.format).toBe("v1-gz")
    expect(decoded?.recipe).toMatchObject({ name: "Old share", createdAt: 7 })
    const legacy = decoded?.recipe as LegacyRecipe
    expect(legacy.steps.map((step) => step.kind)).toEqual(["transform", "output"])
  })

  it("decodes the original plain base64 link forever", () => {
    const bytes = new TextEncoder().encode(v1Payload)
    let binary = ""
    for (const byte of bytes) binary += String.fromCharCode(byte)
    const decoded = decodeShare(btoa(binary))
    expect(decoded?.format).toBe("v1-base64")
    expect(decoded?.recipe.name).toBe("Old share")
  })

  it("accepts a full hash link and rejects garbage", () => {
    const value = encodeShare(recipe())
    expect(decodeShare(`https://example.test/recipes#recipe=${value}`)?.format).toBe("r2")
    expect(decodeShare("not-a-recipe")).toBeNull()
  })
})
