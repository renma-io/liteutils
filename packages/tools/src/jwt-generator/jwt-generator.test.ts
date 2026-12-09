import { createHmac } from "node:crypto"
import { describe, expect, it } from "vitest"
import type { CodeBlock } from "@liteutils/toolkit"
import { runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { signJwt } from "./jwt.ts"

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks[0]
  if (block?.kind !== "code") throw new Error("the first block is not a code block")
  return block as CodeBlock
}

const JWT_IO_PAYLOAD = '{"sub":"1234567890","name":"John Doe","iat":1516239022}'
const JWT_IO_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"

describe("jwt-generator", () => {
  it("matches the canonical HS256 example", () => {
    const signed = signJwt("HS256", JWT_IO_PAYLOAD, "your-256-bit-secret")
    if (!signed.ok) throw new Error(signed.message)
    expect(signed.value.token).toBe(JWT_IO_TOKEN)
  })

  it("matches Node's HMAC for HS384 and HS512", () => {
    for (const [algorithm, hash] of [
      ["HS384", "sha384"],
      ["HS512", "sha512"],
    ] as const) {
      const signed = signJwt(algorithm, JWT_IO_PAYLOAD, "shared-secret")
      if (!signed.ok) throw new Error(signed.message)
      const [header, payload, signature] = signed.value.token.split(".")
      const expected = createHmac(hash, "shared-secret")
        .update(`${header}.${payload}`)
        .digest("base64url")
      expect(signature).toBe(expected)
    }
  })

  it("signs the preset defaults without putting the secret in the output", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    const token = codeOf(result.blocks).code
    expect(token.split(".")).toHaveLength(3)
    expect(result.primaryText).toBe(token)
    expect(token).not.toContain("local-demo-secret")
    expect(result.primaryText).not.toContain("local-demo-secret")
    expect(result.blocks.some((block) => block.kind === "notice")).toBe(true)
  })

  it("returns notices for invalid payloads and an empty secret", () => {
    expect(signJwt("HS256", "{", "secret")).toMatchObject({ ok: false })
    expect(signJwt("HS256", "[]", "secret")).toMatchObject({ ok: false })
    expect(signJwt("HS256", "null", "secret")).toMatchObject({ ok: false })
    expect(signJwt("HS256", "42", "secret")).toMatchObject({ ok: false })
    expect(signJwt("HS256", "{}", "  ")).toMatchObject({ ok: false })
    const emptySecret = signJwt("HS256", "{}", "")
    expect(emptySecret.ok).toBe(false)
    if (!emptySecret.ok) expect(emptySecret.message).toContain("signing secret")
  })

  it("treats an empty JSON object as a valid payload", () => {
    const signed = signJwt("HS256", "{}", "secret")
    if (!signed.ok) throw new Error(signed.message)
    expect(signed.value.payload).toBe("{}")
    expect(signed.value.token.split(".")[1]).toBe("e30")
  })

  it("is non-chainable and never prerendered", () => {
    expect(meta.kind).toBe("compute")
    expect(meta.chain).toBe(false)
    expect(meta.nondeterministic).toBe(true)
    expect(meta.fields.secret).toMatchObject({ type: "text", secret: true })
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "jwt-generator",
      name: "JWT Generator / Signer",
      category: "developer",
      alsoIn: ["security"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
  })
})
