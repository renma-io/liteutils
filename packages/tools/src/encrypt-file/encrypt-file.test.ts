import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/fileFixtures.ts"
import { hasFileMagic, openFile } from "../_shared/crypto.ts"

type EncryptValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<EncryptValues> = {}): EncryptValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<EncryptValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "encrypt-file" }, context())

describe("encrypt-file", () => {
  it("declares the frozen one-file lock job", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: ["any"],
      mimes: [],
      extensions: [],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["any"], arity: "one" })
    expect(meta.primaryAction).toBe("Lock")
    expect(meta.presets[0]?.slug).toBe("encrypt-file")
  })

  it("writes a LUTSIG1 container that opens with the same passphrase", async () => {
    const result = await run([textFile("notes.txt", "Liteutils secret")], {
      passphrase: "correct horse",
    })
    expect(result.primaryText).toContain("Locked notes.txt → notes.txt.enc")
    expect(result.primaryText).toContain("AES-256-GCM · PBKDF2-SHA-256 · 100,000 rounds")
    const block = result.blocks[0]
    if (block?.kind !== "file") throw new Error("the first block is not a file")
    expect(block.name).toBe("notes.txt.enc")
    expect(block.mime).toBe("application/octet-stream")
    const sealed = new Uint8Array(await block.data.arrayBuffer())
    expect(hasFileMagic(sealed)).toBe(true)
    expect(new TextDecoder().decode(openFile(sealed, "correct horse"))).toBe("Liteutils secret")
    expect(() => openFile(sealed, "wrong")).toThrow(/Wrong passphrase/u)
  })

  it("does not double an existing .enc suffix", async () => {
    const result = await run([textFile("notes.txt.enc", "x")], { passphrase: "p" })
    const block = result.blocks[0]
    if (block?.kind !== "file") throw new Error("the first block is not a file")
    expect(block.name).toBe("notes.txt.enc")
  })

  it("requires a passphrase and a file", async () => {
    await expect(run([textFile()])).rejects.toThrow(/Add a passphrase/u)
    await expect(run([], { passphrase: "p" })).rejects.toThrow(/Stage a file/u)
  })

  it("maps the legacy passphrase option", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("encrypt-file has no legacyOptions")
    expect(legacy({}, "encrypt-file")).toEqual({ passphrase: "" })
    expect(legacy({ passphrase: "hunter2" }, "encrypt-file")).toEqual({ passphrase: "hunter2" })
  })
})
