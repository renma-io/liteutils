import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { bytesFile, context } from "../_shared/fileFixtures.ts"
import { sealFile } from "../_shared/crypto.ts"

type DecryptValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<DecryptValues> = {}): DecryptValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<DecryptValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "decrypt-file" }, context())

const locked = (name: string, text: string, passphrase: string): File =>
  bytesFile(name, sealFile(new TextEncoder().encode(text), passphrase))

describe("decrypt-file", () => {
  it("declares the one-file unlock job", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: ["any"],
      mimes: [],
      extensions: [".enc"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["any"], arity: "one" })
    expect(meta.primaryAction).toBe("Unlock")
    expect(meta.presets[0]?.slug).toBe("decrypt-file")
  })

  it("restores the original name, bytes and MIME type", async () => {
    const result = await run([locked("notes.txt.enc", "Liteutils secret", "correct horse")], {
      passphrase: "correct horse",
    })
    expect(result.primaryText).toContain("Unlocked notes.txt.enc → notes.txt")
    const block = result.blocks[0]
    if (block?.kind !== "file") throw new Error("the first block is not a file")
    expect(block.name).toBe("notes.txt")
    expect(block.mime).toBe("text/plain")
    expect(await block.data.text()).toBe("Liteutils secret")
  })

  it("uses a .decrypted name for a container without .enc", async () => {
    const result = await run([locked("report.pdf", "pdf-ish", "p")], { passphrase: "p" })
    const block = result.blocks[0]
    if (block?.kind !== "file") throw new Error("the first block is not a file")
    expect(block.name).toBe("report.decrypted.pdf")
    expect(block.mime).toBe("application/pdf")
  })

  it("rejects a foreign file and a wrong passphrase", async () => {
    await expect(run([bytesFile("notes.txt", new Uint8Array([1, 2, 3]))], { passphrase: "p" }))
      .rejects.toThrow(/not a File Lock .enc file/u)
    await expect(run([locked("notes.txt.enc", "x", "right")], { passphrase: "wrong" }))
      .rejects.toThrow(/Wrong passphrase/u)
  })

  it("requires a passphrase and a file", async () => {
    await expect(run([locked("notes.txt.enc", "x", "p")])).rejects.toThrow(/Add a passphrase/u)
    await expect(run([], { passphrase: "p" })).rejects.toThrow(/Stage a File Lock/u)
  })

  it("maps the legacy passphrase option", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("decrypt-file has no legacyOptions")
    expect(legacy({}, "decrypt-file")).toEqual({ passphrase: "" })
    expect(legacy({ passphrase: "hunter2" }, "decrypt-file")).toEqual({ passphrase: "hunter2" })
  })
})
