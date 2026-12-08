import { describe, expect, it, vi } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import { renderQrSvg } from "../_shared/qr.ts"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const DEFAULT_URL = "https://liteutils.site"
const BASE_VALUES = {
  mode: "url" as const,
  text: "Liteutils keeps this QR local.",
  url: DEFAULT_URL,
  wifiSsid: "Liteutils",
  wifiPassword: "local-only",
  wifiSecurity: "WPA" as const,
  wifiHidden: false,
  vcardName: "Ada Lovelace",
  vcardOrg: "Analytical Engines",
  vcardPhone: "+1 555 0100",
  vcardEmail: "ada@example.com",
  vcardUrl: "https://example.com",
  size: 512,
  errorCorrection: "M" as const,
}

const rawInput = (overrides: Partial<typeof BASE_VALUES> = {}) =>
  definition.compute(
    { ...BASE_VALUES, ...overrides },
    { now: new Date(0), random: () => 0.5, presetSlug: "qr-generator", locale: "en-US" },
  )

const svgOf = (result: ReturnType<typeof computeWith>) => {
  const block = result.blocks[0]
  if (block?.kind !== "svg") throw new Error("the first block is not an SVG")
  return block
}

const statsOf = (result: ReturnType<typeof computeWith>) => {
  const block = result.blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block
}

const noticeTitle = (result: ReturnType<typeof computeWith>): string => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block.title
}

describe("qr-generator", () => {
  it("every preset produces a deterministic SVG answer from its defaults", () => {
    const results = runPresetDefaults(definition, { random: () => 0.5 })
    expect(results).toHaveLength(3)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(DEFAULT_URL)
    expect(svgOf(result)).toMatchObject({
      kind: "svg",
      alt: "URL QR code",
      fileName: "qr-code.svg",
    })
    expect(svgOf(result).svg).toBe(
      renderQrSvg(DEFAULT_URL, {
        errorCorrectionLevel: "M",
        margin: 4,
        width: 512,
        dark: "#211D17",
        light: "#FFFFFF",
      }),
    )
    expect(svgOf(result).svg).toContain('width="512" height="512"')
    expect(svgOf(result).svg).toContain(`<title>${DEFAULT_URL}</title>`)
    expect(statsOf(result).items).toEqual([
      { label: "Content", value: "URL" },
      { label: "Payload", value: DEFAULT_URL },
      { label: "Size", value: "512 × 512 px" },
      { label: "Error correction", value: "M · 15% recovery" },
      { label: "Quiet zone", value: "4 modules" },
    ])
  })

  it("renders identical SVG without a random or clock source", () => {
    const random = vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("QR rendering must not use Math.random")
    })
    try {
      const first = computeWith(definition, { mode: "text", text: "A quiet little payload" })
      const second = computeWith(definition, { mode: "text", text: "A quiet little payload" })
      expect(first).toEqual(second)
      expect(svgOf(first).svg).toBe(svgOf(second).svg)
      expect(svgOf(first).svg).toContain("<title>A quiet little payload</title>")
    } finally {
      random.mockRestore()
    }
  })

  it("builds the exact legacy Wi-Fi payload with escaping and security options", () => {
    const result = computeWith(definition, {
      mode: "wifi",
      wifiSsid: "Cafe;Guest",
      wifiPassword: "pa:ss\\word",
      wifiSecurity: "WEP",
      wifiHidden: true,
    })
    expect(result.primaryText).toBe(`WIFI:T:WEP;S:Cafe\\;Guest;P:pa\\:ss\\\\word;H:true;;`)
    expect(svgOf(result).alt).toBe("Wi-Fi QR code")
    expect(statsOf(result).items.slice(0, 2)).toEqual([
      { label: "Content", value: "Wi-Fi" },
      {
        label: "Payload",
        value: `WIFI:T:WEP;S:Cafe\\;Guest;P:pa\\:ss\\\\word;H:true;;`,
      },
    ])

    const open = computeWith(definition, {
      mode: "wifi",
      wifiSsid: " Library ",
      wifiPassword: "",
      wifiSecurity: "nopass",
      wifiHidden: false,
    })
    expect(open.primaryText).toBe("WIFI:T:nopass;S:Library;P:;H:false;;")
  })

  it("builds a vCard payload and escapes separators", () => {
    const result = computeWith(definition, {
      mode: "vcard",
      vcardName: "Ada; Lovelace",
      vcardOrg: "Analytical, Engines",
      vcardPhone: "+1 555 0100",
      vcardEmail: "ada@example.com",
      vcardUrl: "https://example.com",
    })
    expect(result.primaryText).toBe(
      [
        "BEGIN:VCARD",
        "VERSION:3.0",
        "FN:Ada\\; Lovelace",
        "ORG:Analytical\\, Engines",
        "TEL;TYPE=CELL:+1 555 0100",
        "EMAIL:ada@example.com",
        "URL:https://example.com",
        "END:VCARD",
      ].join("\n"),
    )
    expect(svgOf(result).alt).toBe("Contact card QR code")
    const minimal = computeWith(definition, {
      mode: "vcard",
      vcardName: "Grace Hopper",
      vcardOrg: "",
      vcardPhone: "",
      vcardEmail: "",
      vcardUrl: "",
    })
    expect(minimal.primaryText).toBe("BEGIN:VCARD\nVERSION:3.0\nFN:Grace Hopper\nEND:VCARD")
    expect(noticeTitle(computeWith(definition, { mode: "vcard", vcardName: "" }))).toBe(
      "Enter the full name for the contact card.",
    )
  })

  it("keeps text and URL trimming and the old empty-input notices", () => {
    expect(computeWith(definition, { mode: "text", text: "  hello  " }).primaryText).toBe("hello")
    expect(
      computeWith(definition, { mode: "url", url: "  https://example.com/x  " }).primaryText,
    ).toBe("https://example.com/x")
    expect(noticeTitle(computeWith(definition, { mode: "text", text: "   " }))).toBe(
      "Enter the text to place in the QR code.",
    )
    expect(noticeTitle(computeWith(definition, { mode: "url", url: "" }))).toBe(
      "Enter a URL to place in the QR code.",
    )
    expect(noticeTitle(computeWith(definition, { mode: "wifi", wifiSsid: " " }))).toBe(
      "Enter the Wi-Fi network name.",
    )
  })

  it("clamps the size and applies every error correction level", () => {
    const tooSmall = rawInput({ size: 32 })
    expect(statsOf(tooSmall).items[2]).toEqual({ label: "Size", value: "128 × 128 px" })
    expect(svgOf(tooSmall).svg).toContain('width="128" height="128"')

    const tooLarge = rawInput({ size: 9000 })
    expect(statsOf(tooLarge).items[2]).toEqual({ label: "Size", value: "2048 × 2048 px" })

    const rounded = rawInput({ size: 512.6 })
    expect(statsOf(rounded).items[2]).toEqual({ label: "Size", value: "513 × 513 px" })

    const levels = [
      ["L", "L · 7% recovery"],
      ["M", "M · 15% recovery"],
      ["Q", "Q · 25% recovery"],
      ["H", "H · 30% recovery"],
    ] as const
    for (const [level, label] of levels) {
      const result = computeWith(definition, { size: 256, errorCorrection: level })
      expect(statsOf(result).items[3]).toEqual({ label: "Error correction", value: label })
    }
  })

  it("maps every legacy option and falls back on malformed values", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("qr-generator has no legacyOptions")

    expect(legacyOptions({}, "qr-generator")).toEqual({
      mode: "url",
      text: "Liteutils keeps this QR local.",
      url: DEFAULT_URL,
      wifiSsid: "Liteutils",
      wifiPassword: "local-only",
      wifiSecurity: "WPA",
      wifiHidden: false,
      vcardName: "Ada Lovelace",
      vcardOrg: "Analytical Engines",
      vcardPhone: "+1 555 0100",
      vcardEmail: "ada@example.com",
      vcardUrl: "https://example.com",
      size: 512,
      errorCorrection: "M",
    })
    expect(
      legacyOptions(
        {
          mode: "wifi",
          text: "ignored",
          url: "https://example.com",
          wifiSsid: "Cafe",
          wifiPassword: "secret",
          wifiSecurity: "WEP",
          wifiHidden: "true",
          size: "256",
          errorCorrection: "h",
        },
        "qr-generator",
      ),
    ).toEqual({
      mode: "wifi",
      text: "ignored",
      url: "https://example.com",
      wifiSsid: "Cafe",
      wifiPassword: "secret",
      wifiSecurity: "WEP",
      wifiHidden: true,
      vcardName: "Ada Lovelace",
      vcardOrg: "Analytical Engines",
      vcardPhone: "+1 555 0100",
      vcardEmail: "ada@example.com",
      vcardUrl: "https://example.com",
      size: 256,
      errorCorrection: "H",
    })
    expect(
      legacyOptions(
        {
          mode: "poster",
          wifiSecurity: "wpa",
          wifiHidden: "false",
          size: "32",
          errorCorrection: "best",
        },
        "qr-generator",
      ),
    ).toMatchObject({
      mode: "url",
      wifiSecurity: "WPA",
      wifiHidden: false,
      size: 128,
      errorCorrection: "M",
    })
    expect(legacyOptions({ size: "not a number" }, "qr-generator")).toMatchObject({ size: 512 })
    expect(legacyOptions({ size: "99999" }, "qr-generator")).toMatchObject({ size: 2048 })
  })

  it("ships the old fields, original copy, text output and no actions", () => {
    expect(definition.meta).toBe(meta)
    expect(meta.id).toBe("qr-generator")
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("text")
    expect(meta.icon).toBe("compass")
    expect(meta).not.toHaveProperty("nondeterministic")
    expect(meta).not.toHaveProperty("accepts")
    expect(definition.actions).toBeUndefined()
    expect(definition.view).toBeUndefined()
    expect(meta.presets).toHaveLength(3)
    expect(Object.keys(meta.fields)).toEqual([
      "mode",
      "text",
      "url",
      "wifiSsid",
      "wifiPassword",
      "wifiSecurity",
      "wifiHidden",
      "vcardName",
      "vcardOrg",
      "vcardPhone",
      "vcardEmail",
      "vcardUrl",
      "size",
      "errorCorrection",
    ])
    expect(meta.fields.text).toMatchObject({ type: "text", multiline: true })
    expect(meta.fields.text).not.toHaveProperty("primary")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "qr-generator",
      "vcard-qr",
      "wifi-qr",
    ])
    expect(
      meta.presets.map((preset) => ("locked" in preset ? preset.locked?.mode : undefined)),
    ).toEqual([undefined, "vcard", "wifi"])

    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "qr-generator",
      name: "QR Code Generator",
      category: "utilities",
      alsoIn: ["business", "social"],
      defaults: {
        mode: "url",
        size: 512,
        errorCorrection: "M",
      },
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
  })
})
