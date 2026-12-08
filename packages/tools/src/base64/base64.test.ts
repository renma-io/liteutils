import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const noticeTitle = (result: ReturnType<typeof computeWith>): string => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block.title
}

describe("base64", () => {
  it("encodes the legacy default and supports the URL-safe and data URL forms", () => {
    const result = runPresetDefaults(definition)[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(result.primaryText).toBe("aGVsbG8=")

    expect(computeWith(definition, { text: "hello" }).primaryText).toBe("aGVsbG8=")
    expect(computeWith(definition, { text: "??>>", urlSafe: true }).primaryText).toBe(
      "Pz8-Pg",
    )
    expect(computeWith(definition, { text: "hello", dataUrl: true }).primaryText).toBe(
      "data:text/plain;charset=utf-8;base64,aGVsbG8=",
    )
  })

  it("ships a decode preset that starts from readable Base64 and hides encode controls", () => {
    const preset = meta.presets.find((candidate) => candidate.slug === "base64-decode")
    expect(preset).toMatchObject({
      name: "Base64 Decoder",
      category: "developer",
      locked: { mode: "decode", urlSafe: false, dataUrl: false },
    })
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo).toHaveLength(3)
    const result = runPresetDefaults(definition)[1]
    expect(result?.primaryText).toBe("hello, world!")
  })

  it("decodes standard, URL-safe, missing padding and data URL values", () => {
    expect(computeWith(definition, { mode: "decode", text: "aGVsbG8=" }).primaryText).toBe("hello")
    expect(computeWith(definition, { mode: "decode", text: "aGVsbG8" }).primaryText).toBe("hello")
    expect(computeWith(definition, { mode: "decode", text: "Pz8-Pg" }).primaryText).toBe("??>>")
    expect(
      computeWith(definition, {
        mode: "decode",
        text: "data:text/plain;charset=utf-8;base64,aGVsbG8=",
      }).primaryText,
    ).toBe("hello")
    expect(
      computeWith(definition, { mode: "decode", text: "data:text/plain,hello%20world" })
        .primaryText,
    ).toBe("hello world")
  })

  it("returns notices for empty and invalid input", () => {
    expect(noticeTitle(computeWith(definition, { text: "  " }))).toBe(
      "Could not convert this value",
    )
    expect(noticeTitle(computeWith(definition, { mode: "decode", text: "aGVsbG8*" }))).toBe(
      "Could not convert this value",
    )
    expect(
      noticeTitle(computeWith(definition, { mode: "decode", text: "//79" })),
    ).toBe("Could not convert this value")
  })

  it("maps every legacy option", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("base64 has no legacyOptions")
    expect(legacy({}, "base64")).toEqual({
      mode: "encode",
      urlSafe: false,
      dataUrl: false,
    })
    expect(
      legacy(
        { text: "aGVsbG8=", mode: "decode", urlSafe: "true", dataUrl: "on" },
        "base64",
      ),
    ).toEqual({ mode: "decode", urlSafe: true, dataUrl: true })
    expect(legacy({ mode: "other", urlSafe: "no" }, "base64")).toMatchObject({
      mode: "encode",
      urlSafe: false,
    })
  })
})
