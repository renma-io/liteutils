import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const NOW = new Date("2026-01-02T00:00:00.000Z")
const NOW_SECONDS = Math.floor(NOW.getTime() / 1000)
const SAMPLE_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsImFkbWluIjp0cnVlLCJpYXQiOjE3MzU2ODk2MDAsImV4cCI6MTc2NzIyNTYwMH0.uNqfhSOGUADCLg53k1iOwMkIVJqk0Xpw1XYpbbQntYE"
const INSPECT_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZW1vLXVzZXIiLCJuYW1lIjoiQWRhIExvdmVsYWNlIiwiaWF0IjoxNzM1NjAzMjAwLCJleHAiOjE3MzU2ODk2MDB9.CclKnXr7e2G1Za8TMcqqLUh_lCmgdGJKLdwbveB-f2o"
const HS384_TOKEN =
  "eyJhbGciOiJIUzM4NCIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJoczM4NC11c2VyIiwiaWF0IjoxNzAwMDAwMDAwLCJleHAiOjIwMDAwMDAwMDB9.W477X4w5Lr7bIInfWE1rQWo4gCrxlwsIcWFZ2SL4_gOiRhsfM7Fovjlwn0Ji3aAr"
const HS512_TOKEN =
  "eyJhbGciOiJIUzUxMiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJoczUxMi11c2VyIiwibmJmIjoxNzAwMDAwMDAwLCJleHAiOjIwMDAwMDAwMDB9.KV_KIi2eb46bRlSRlKZCzFGhq3We_4BTAS5mtIGoDfSaGiTzz7xU69dFOhPjxsRrx2yKZdG9MHYNfwdHGECsUg"
const NO_EXPIRY_TOKEN =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJuby1leHBpcnktdXNlciIsIm5hbWUiOiJHcmFjZSBIb3BwZXIifQ.Y2F7JJM4Aerq2-BNWI3n1I2ULMWJ-H9zbeCbvlu7kGM"
const SECRET = "liteutils-demo"
const NON_HMAC_TOKEN = "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.e30.c2ln"

const context = (presetSlug: string, now = NOW) => ({
  now,
  random: () => 0.5,
  presetSlug,
  locale: "en-US",
})

const decoder = (text: string, secret: string, now = NOW) =>
  definition.compute({ text, secret }, context("jwt-decoder", now))

const inspector = (text: string, secret: string, now = NOW) =>
  definition.compute({ text, secret }, context("jwt-inspect", now))

const signatureLine = (result: ReturnType<typeof decoder>): string => {
  const lines = (result.primaryText ?? "").split("\n")
  return lines.at(-1)?.trim() ?? ""
}

describe("jwt-decoder", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition, { now: NOW, random: () => 0.5 })
    expect(results).toHaveLength(2)
    const [decoded, inspected] = results
    if (decoded === undefined || inspected === undefined) {
      throw new Error("a preset produced no result")
    }

    expect(decoded.primaryText).toContain("JWT · HS256")
    expect(decoded.primaryText).toContain('"name": "Ada Lovelace"')
    expect(decoded.primaryText).toContain("valid · HMAC-HS256")
    expect(decoded.blocks[0]).toMatchObject({ kind: "code", language: "json" })

    const receipt = JSON.parse(inspected.primaryText ?? "") as Record<string, unknown>
    expect(receipt["signature"]).toEqual({ checked: true, algorithm: "HS256", valid: true })
    expect(inspected.blocks[0]?.kind).toBe("json")
  })

  it("prints the exact legacy Token Peek receipt", () => {
    const result = decoder(SAMPLE_TOKEN, SECRET)
    expect(result.primaryText).toBe(
      [
        "JWT · HS256",
        "",
        "Header",
        "{",
        '  "alg": "HS256",',
        '  "typ": "JWT"',
        "}",
        "",
        "Payload",
        "{",
        '  "sub": "1234567890",',
        '  "name": "Ada Lovelace",',
        '  "admin": true,',
        '  "iat": 1735689600,',
        '  "exp": 1767225600',
        "}",
        "",
        "Claims",
        "  exp  1767225600 · 2026-01-01T00:00:00.000Z · expired",
        "  iat  1735689600 · 2025-01-01T00:00:00.000Z",
        "",
        "Signature",
        "  valid · HMAC-HS256",
      ].join("\n"),
    )
  })

  it("verifies HS256, HS384 and HS512 HMACs exactly", () => {
    expect(signatureLine(decoder(SAMPLE_TOKEN, SECRET))).toBe("valid · HMAC-HS256")
    expect(signatureLine(decoder(HS384_TOKEN, SECRET))).toBe("valid · HMAC-HS384")
    expect(signatureLine(decoder(HS512_TOKEN, SECRET))).toBe("valid · HMAC-HS512")
    expect(signatureLine(decoder(SAMPLE_TOKEN, "wrong secret"))).toBe(
      "invalid · the signature does not match the secret",
    )
  })

  it("accepts a Bearer prefix and strips token whitespace", () => {
    const result = decoder(`  Bearer ${SAMPLE_TOKEN.replaceAll(".", " . ")}  `, SECRET)
    expect(result.primaryText).toContain("JWT · HS256")
    expect(signatureLine(result)).toBe("valid · HMAC-HS256")
  })

  it("reports non-HMAC and unchecked signatures without pretending to verify", () => {
    expect(signatureLine(decoder(NON_HMAC_TOKEN, SECRET))).toBe(
      "not checked · RS256 is not an HMAC algorithm",
    )
    expect(signatureLine(decoder(SAMPLE_TOKEN, ""))).toBe(
      "not checked · add an HMAC secret to verify",
    )
  })

  it("keeps the legacy malformed-token notices", () => {
    expect(decoder("   ", SECRET).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Paste a JWT first.",
    })
    expect(decoder("a.b", SECRET).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "A JWT needs three dot-separated parts; this one has 2.",
    })
    expect(decoder("!!!!.e30.c2ln", SECRET).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: /^The token contains invalid Base64URL data\./u,
    })
    expect(decoder("bm90IGpzb24.e30.c2ln", SECRET).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: /^The JWT header is not valid JSON\./u,
    })
    expect(decoder("W10.e30.c2ln", SECRET).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "The JWT header must be a JSON object.",
    })
  })

  it("prints the exact Token Inspect receipt and expiry status", () => {
    const result = inspector(INSPECT_TOKEN, SECRET)
    expect(JSON.parse(result.primaryText ?? "")).toEqual({
      header: { alg: "HS256", typ: "JWT" },
      payload: {
        sub: "demo-user",
        name: "Ada Lovelace",
        iat: 1735603200,
        exp: 1735689600,
      },
      claims: {
        status: "expired",
        validNow: false,
        expired: true,
        notYetValid: false,
        issuedAt: "2024-12-31T00:00:00.000Z",
        expiresAt: "2025-01-01T00:00:00.000Z",
        secondsRemaining: 1735689600 - NOW_SECONDS,
        checkedAt: "2026-01-02T00:00:00.000Z",
      },
      signature: { checked: true, algorithm: "HS256", valid: true },
    })
  })

  it("classifies no-expiry, not-yet-valid and valid tokens", () => {
    const noExpiry = inspector(NO_EXPIRY_TOKEN, SECRET)
    expect(JSON.parse(noExpiry.primaryText ?? "")).toMatchObject({
      claims: { status: "no expiry", expired: false, validNow: true },
    })

    const future = new Date("2022-01-01T00:00:00.000Z")
    const notYetValid = inspector(HS512_TOKEN, SECRET, future)
    expect(JSON.parse(notYetValid.primaryText ?? "")).toMatchObject({
      claims: { status: "not yet valid", notYetValid: true, validNow: false },
      signature: { checked: true, algorithm: "HS512", valid: true },
    })

    const later = new Date("2025-01-01T00:00:00.000Z")
    const valid = inspector(HS512_TOKEN, SECRET, later)
    expect(JSON.parse(valid.primaryText ?? "")).toMatchObject({
      claims: { status: "valid", validNow: true, expiresAt: "2033-05-18T03:33:20.000Z" },
    })
  })

  it("keeps the inspector's signature reasons and error notices", () => {
    const wrong = JSON.parse(inspector(INSPECT_TOKEN, "wrong secret").primaryText ?? "")
    expect(wrong.signature).toEqual({ checked: true, algorithm: "HS256", valid: false })

    const badSignature = JSON.parse(
      inspector(INSPECT_TOKEN.slice(0, INSPECT_TOKEN.lastIndexOf(".") + 1) + "***", SECRET)
        .primaryText ?? "",
    )
    expect(badSignature.signature).toEqual({
      checked: true,
      algorithm: "HS256",
      valid: false,
      reason: "The signature is not valid Base64URL.",
    })

    const nonHmac = JSON.parse(inspector(NON_HMAC_TOKEN, SECRET).primaryText ?? "")
    expect(nonHmac.signature).toEqual({
      checked: false,
      algorithm: "RS256",
      reason: "This tool verifies HMAC signatures only. The token uses another algorithm.",
    })

    const unchecked = JSON.parse(inspector(INSPECT_TOKEN, "").primaryText ?? "")
    expect(unchecked.signature).toEqual({
      checked: false,
      reason: "Add an HMAC secret to check an HS256, HS384, or HS512 signature.",
    })

    expect(inspector("   ", SECRET).blocks[0]).toMatchObject({ title: "Paste a JWT first." })
    expect(inspector("a.b", SECRET).blocks[0]).toMatchObject({
      title: "A signed JWT has three parts separated by dots. This one does not.",
    })
    expect(inspector(".e30.c2ln", SECRET).blocks[0]).toMatchObject({
      title: "The JWT is missing its header, payload, or signature.",
    })
    expect(inspector("!!!!.e30.c2ln", SECRET).blocks[0]).toMatchObject({
      title: "The JWT header is not valid Base64URL.",
    })
    expect(inspector("bm90IGpzb24.e30.c2ln", SECRET).blocks[0]).toMatchObject({
      title: "The JWT header is not valid JSON.",
    })
    expect(inspector("W10.e30.c2ln", SECRET).blocks[0]).toMatchObject({
      title: "The JWT header is not a JSON object.",
    })
  })

  it("maps both legacy slugs and their old empty defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("jwt-decoder has no legacyOptions")

    expect(legacyOptions({}, "jwt-decoder")).toEqual({ text: "", secret: "" })
    expect(legacyOptions({}, "jwt-inspect")).toEqual({ text: "", secret: "" })
    expect(legacyOptions({ text: SAMPLE_TOKEN, secret: SECRET }, "jwt-decoder")).toEqual({
      text: SAMPLE_TOKEN,
      secret: SECRET,
    })
    expect(legacyOptions({ text: INSPECT_TOKEN }, "jwt-inspect")).toEqual({
      text: INSPECT_TOKEN,
      secret: "",
    })
  })

  it("ships both presets with the old fields, original copy and text output", () => {
    expect(definition.meta).toBe(meta)
    expect(meta.id).toBe("jwt-decoder")
    expect(meta.kind).toBe("compute")
    expect(meta.nondeterministic).toBe(true)
    expect(meta.layout).toBe("split-text")
    expect(meta.icon).toBe("terminal")
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "json", "csv"])
    expect(meta.presets.map((preset) => preset.slug)).toEqual(["jwt-decoder", "jwt-inspect"])

    expect(meta.fields.text).toMatchObject({
      type: "text",
      default: "",
      primary: true,
      multiline: true,
      mono: true,
    })
    expect(meta.fields.secret).toMatchObject({
      type: "text",
      default: "",
      label: "HMAC secret (optional)",
      placeholder: "Shared secret",
    })

    const [decoderPreset, inspectorPreset] = meta.presets
    expect(decoderPreset).toMatchObject({
      name: "JWT Decoder",
      category: "developer",
      alsoIn: ["security"],
      defaults: { text: SAMPLE_TOKEN, secret: SECRET },
    })
    expect(inspectorPreset).toMatchObject({
      name: "Token Inspector",
      category: "security",
      icon: "lock",
      defaults: { text: INSPECT_TOKEN, secret: SECRET },
    })
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
    }
  })
})
