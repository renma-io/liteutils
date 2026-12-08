import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context } from "../_shared/pdfFixtures.ts"

type KeyValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<KeyValues> = {}): KeyValues => {
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  Object.assign(raw, overrides)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = (overrides: Partial<KeyValues> = {}) =>
  definition.run(
    { files: [], values: values(overrides), presetSlug: "key-pair-generator" },
    context(),
  )

const codeBlocks = (result: Awaited<ReturnType<typeof run>>) => {
  const blocks = result.blocks.filter((block) => block.kind === "code")
  if (blocks.some((block) => block.kind !== "code")) throw new Error("expected code only")
  return blocks
}

const statsOf = (result: Awaited<ReturnType<typeof run>>) => {
  const stats = result.blocks.find((block) => block.kind === "stats")
  if (stats?.kind !== "stats") throw new Error("missing stats")
  return stats
}

describe("key-generator", () => {
  it("covers the three inventory rows as a zero-file job", () => {
    expect(meta.id).toBe("key-generator")
    expect(meta.kind).toBe("job")
    expect(meta.chain).toBe(false)
    expect(meta.accepts).toEqual({
      tokens: [],
      mimes: [],
      extensions: [],
      multiple: false,
      min: 0,
      max: 0,
    })
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "key-pair-generator",
      "rsa-key-generator",
      "ssh-key-generator",
    ])
    expect(meta.presets[1]?.locked).toMatchObject({ algorithm: "rsa-3072" })
    expect(meta.presets[2]?.locked).toMatchObject({ algorithm: "ed25519", view: "ssh" })
    expect(definition.runsIn).toBe("worker")
  })

  it("generates an ECDSA P-256 PEM pair from the default preset", async () => {
    const result = await run()
    const blocks = codeBlocks(result)
    expect(blocks).toHaveLength(2)
    expect(blocks[0]?.code).toContain("-----BEGIN PRIVATE KEY-----")
    expect(blocks[0]?.code).toContain("-----END PRIVATE KEY-----")
    expect(blocks[1]?.code).toContain("-----BEGIN PUBLIC KEY-----")
    const privateLines = (blocks[0]?.code ?? "").split("\n")
    for (const line of privateLines.slice(1, -1)) expect(line.length).toBeLessThanOrEqual(64)
    const stats = statsOf(result)
    expect(stats.items).toContainEqual({ label: "Algorithm", value: "ECDSA P-256" })
    expect(stats.items).toContainEqual({ label: "Key size", value: "256 bits" })
    const fingerprint = stats.items.find((item) => item.label === "Fingerprint")?.value ?? ""
    expect(fingerprint).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/u)
    expect(result.primaryText).toContain("BEGIN PRIVATE KEY")
    expect(result.primaryText).toContain("BEGIN PUBLIC KEY")
  })

  it("generates an RSA 2048 PEM pair and reports its size", async () => {
    const result = await run({ algorithm: "rsa-2048", view: "pem" })
    const blocks = codeBlocks(result)
    expect(blocks[0]?.code).toContain("BEGIN PRIVATE KEY")
    expect(statsOf(result).items).toContainEqual({ label: "Algorithm", value: "RSA 2048" })
    expect(statsOf(result).items).toContainEqual({ label: "Key size", value: "2048 bits" })
  })

  it("writes an Ed25519 OpenSSH key with a matching public line and fingerprint", async () => {
    const result = await run({ algorithm: "ed25519", view: "ssh", comment: "ada@example.test" })
    const blocks = codeBlocks(result)
    expect(blocks[0]?.code).toContain("-----BEGIN OPENSSH PRIVATE KEY-----")
    expect(blocks[0]?.code).toContain("-----END OPENSSH PRIVATE KEY-----")
    expect(blocks[1]?.code).toMatch(/^ssh-ed25519 [A-Za-z0-9+/=]+ ada@example\.test$/u)
    const body = (blocks[0]?.code ?? "")
      .replace("-----BEGIN OPENSSH PRIVATE KEY-----", "")
      .replace("-----END OPENSSH PRIVATE KEY-----", "")
      .replaceAll(/\s/gu, "")
    const decoded = atob(body)
    expect(decoded.startsWith("openssh-key-v1\u0000")).toBe(true)
    expect(decoded).toContain("ssh-ed25519")
    expect(blocks[0]?.fileName).toBe("id_ed25519")
    expect(blocks[1]?.fileName).toBe("id_ed25519.pub")
    expect(result.blocks.some((block) => block.kind === "notice" && block.tone === "warn")).toBe(
      true,
    )
    expect(result.primaryText).toContain("ssh-ed25519 ")
  })

  it("omits a trailing comment when the SSH comment is blank", async () => {
    const result = await run({ algorithm: "ed25519", view: "ssh", comment: "  " })
    const publicBlock = codeBlocks(result)[1]
    expect(publicBlock?.code).toMatch(/^ssh-ed25519 [A-Za-z0-9+/=]+$/u)
  })

  it("keeps the copy original and inside the catalog rules", () => {
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })
})
