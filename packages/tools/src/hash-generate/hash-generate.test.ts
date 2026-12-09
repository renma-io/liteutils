import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/fileFixtures.ts"

type HashValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<HashValues> = {}): HashValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<HashValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "hash-generate" }, context())

describe("hash-generate", () => {
  it("declares a worker job with the legacy option ids", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: [],
      mimes: [],
      extensions: [],
      multiple: false,
      min: 0,
    })
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.primaryAction).toBe("Hash")
    expect(meta.presets[0]?.slug).toBe("hash-generate")
  })

  it("hashes text with SHA-256 by default and reports byte size", async () => {
    const result = await run([], { text: "hello" })
    expect(result.primaryText).toContain("SHA-256 · text · 5 bytes")
    expect(result.primaryText).toContain(
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    )
  })

  it("ships the text-first Hash Generator preset beside the live file-capable page", () => {
    const preset = meta.presets.find((candidate) => candidate.slug === "hash-generator")
    expect(preset).toMatchObject({
      name: "Text Hash Generator",
      category: "developer",
      alsoIn: ["security"],
      defaults: { source: "text", text: "hello" },
    })
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo).toHaveLength(3)
  })

  it("hashes the text preset's default without staging a file", async () => {
    const result = await definition.run(
      {
        files: [],
        values: values({ source: "text", text: "hello" }),
        presetSlug: "hash-generator",
      },
      context(),
    )
    expect(result.primaryText).toContain("SHA-256 · text · 5 bytes")
    expect(result.primaryText).toContain(
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    )
  })

  it("hashes a staged file when auto chooses the file", async () => {
    const result = await run([textFile("hello.txt", "hello")], { text: "ignored" })
    expect(result.primaryText).toContain("SHA-256 · hello.txt · 5 bytes")
    expect(result.primaryText).toContain(
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    )
  })

  it("honours text mode and the other algorithms", async () => {
    const result = await run([textFile("hello.txt", "hello")], {
      source: "text",
      text: "hello",
      algorithm: "SHA-1",
    })
    expect(result.primaryText).toContain("SHA-1 · text · 5 bytes")
    expect(result.primaryText).toContain("aaf4c61ddcc5e8a2dabede0f3b482cd9aea9434d")
  })

  it("computes the frozen HMAC form", async () => {
    const result = await run([], {
      text: "The quick brown fox jumps over the lazy dog",
      secret: "key",
      algorithm: "SHA-256",
    })
    expect(result.primaryText).toContain("HMAC-SHA-256 · text · 43 bytes")
    expect(result.primaryText).toContain(
      "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8",
    )
  })

  it("rejects a missing file or empty text", async () => {
    await expect(run([], { source: "file" })).rejects.toThrow(/Stage a file/u)
    await expect(run([], { source: "text" })).rejects.toThrow(/Paste text/u)
  })

  it("maps legacy source and algorithm aliases", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("hash-generate has no legacyOptions")
    expect(legacy({}, "hash-generate")).toEqual({
      source: "auto",
      algorithm: "SHA-256",
      secret: "",
    })
    expect(legacy({ source: "file", algorithm: "sha512", secret: "s" }, "hash-generate")).toEqual({
      source: "file",
      algorithm: "SHA-512",
      secret: "s",
    })
    expect(legacy({ source: "other", algorithm: "MD5" }, "hash-generate")).toMatchObject({
      source: "auto",
      algorithm: "SHA-256",
    })
  })
})
