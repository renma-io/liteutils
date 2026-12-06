import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const RFC_SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
const DEFAULT_SECRET = "JBSWY3DPEHPK3PXP"

const at = (seconds: number) => new Date(seconds * 1000)

const totp = (secret: string, seconds: number) =>
  computeWith(definition, { secret }, { now: at(seconds), random: () => 0.5 })

const metricOf = (result: ReturnType<typeof totp>) => {
  const block = result.blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block
}

const statsOf = (result: ReturnType<typeof totp>) => {
  const block = result.blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block
}

describe("totp-generator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition, { now: at(59), random: () => 0.5 })
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(result.primaryText).toBe("996 554")
    expect(metricOf(result)).toMatchObject({
      kind: "metric",
      label: "Current code",
      value: "996 554",
      caption: "Expires in 1s",
    })
  })

  it("matches the exact RFC 6238 SHA-1 vectors", () => {
    const cases: ReadonlyArray<readonly [seconds: number, code: string]> = [
      [59, "287082"],
      [1_111_111_109, "081804"],
      [1_111_111_111, "050471"],
      [1_234_567_890, "005924"],
      [2_000_000_000, "279037"],
      [20_000_000_000, "353130"],
    ]
    for (const [seconds, code] of cases) {
      const result = totp(RFC_SECRET, seconds)
      expect(metricOf(result).value, String(seconds)).toBe(`${code.slice(0, 3)} ${code.slice(3)}`)
      expect(result.primaryText).toBe(`${code.slice(0, 3)} ${code.slice(3)}`)
    }
  })

  it("keeps a synchronous result with the current and next code", () => {
    const result = totp(DEFAULT_SECRET, 59)
    expect(result.blocks).toHaveLength(3)
    expect(metricOf(result)).toMatchObject({
      value: "996 554",
      caption: "Expires in 1s",
    })
    expect(statsOf(result).items).toEqual([
      { label: "Next code", value: "602 287" },
      { label: "Window", value: "30 seconds" },
      { label: "Algorithm", value: "SHA-1 · 6 digits" },
      { label: "Clock", value: "Your device clock" },
    ])

    const boundary = totp(DEFAULT_SECRET, 60)
    expect(metricOf(boundary).caption).toBe("Expires in 30s")
    expect(metricOf(boundary).value).toBe("602 287")
  })

  it("normalises Base32 whitespace, hyphens, padding and case", () => {
    const canonical = totp(DEFAULT_SECRET, 59)
    for (const secret of [
      "jbsw y3dp ehpk 3pxp",
      "JBSW-Y3DP-EHPK-3PXP",
      "JBSWY3DPEHPK3PXP====",
      "  jbswy3dpehpk3pxp  ",
    ]) {
      expect(totp(secret, 59).primaryText, secret).toBe(canonical.primaryText)
    }
  })

  it("reads an otpauth label and issuer without changing the code", () => {
    const result = totp(
      `otpauth://totp/Example:alice@example.com?secret=${DEFAULT_SECRET}&issuer=Example`,
      59,
    )
    expect(result.primaryText).toBe("996 554")
    expect(statsOf(result).items).toContainEqual({ label: "Issuer", value: "Example" })
    expect(statsOf(result).items).toContainEqual({
      label: "Account",
      value: "Example:alice@example.com",
    })

    const brokenLabel = totp(`otpauth://totp/%E0%A4%A?secret=${DEFAULT_SECRET}`, 59)
    expect(brokenLabel.primaryText).toBe("996 554")
    expect(statsOf(brokenLabel).items.some((item) => item.label === "Account")).toBe(false)
  })

  it("keeps the legacy secret and otpauth errors as notices", () => {
    const noticeTitle = (secret: string): string => {
      const block = totp(secret, 59).blocks[0]
      if (block?.kind !== "notice") throw new Error("the first block is not a notice")
      return block.title
    }

    expect(noticeTitle("")).toBe("The TOTP secret is empty.")
    expect(noticeTitle("   ")).toBe("The TOTP secret is empty.")
    expect(noticeTitle("JBSWY3DP!!!!")).toBe('The TOTP secret contains "!", which is not Base32.')
    expect(noticeTitle("A")).toBe("The TOTP secret is too short.")
    expect(noticeTitle("otpauth://hotp/Example?secret=JBSWY3DPEHPK3PXP")).toBe(
      "Only time-based otpauth://totp links are supported.",
    )
    expect(noticeTitle("otpauth://totp/Example")).toBe(
      "The otpauth link does not contain a secret.",
    )
    expect(noticeTitle("otpauth://[")).toBe("That otpauth link could not be parsed.")
  })

  it("maps the legacy secret and keeps an empty value empty", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("totp-generator has no legacyOptions")

    expect(legacyOptions({}, "totp-generator")).toEqual({ secret: DEFAULT_SECRET })
    expect(legacyOptions({ secret: RFC_SECRET }, "totp-generator")).toEqual({ secret: RFC_SECRET })
    expect(legacyOptions({ secret: "" }, "totp-generator")).toEqual({ secret: "" })
    expect(legacyOptions({ secret: "  abc  " }, "totp-generator")).toEqual({ secret: "  abc  " })
  })

  it("ships the old field, original copy and a nondeterministic text output", () => {
    expect(definition.meta).toBe(meta)
    expect(meta.id).toBe("totp-generator")
    expect(meta.kind).toBe("compute")
    expect(meta.nondeterministic).toBe(true)
    expect(meta.layout).toBe("form")
    expect(meta.output).toBe("text")
    expect(meta.icon).toBe("lock")
    expect(meta.presets).toHaveLength(1)

    expect(meta.fields.secret).toMatchObject({
      type: "text",
      default: DEFAULT_SECRET,
      label: "Base32 secret or otpauth link",
      placeholder: DEFAULT_SECRET,
    })
    expect(meta.fields).not.toHaveProperty("text")

    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "totp-generator",
      name: "2FA Code Generator (TOTP)",
      category: "security",
      alsoIn: ["developer"],
      defaults: { secret: DEFAULT_SECRET },
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
  })
})
