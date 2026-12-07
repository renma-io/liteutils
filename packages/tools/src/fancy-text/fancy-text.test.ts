import { describe, expect, it } from "vitest"
import {
  type Block,
  decodeValues,
  type Preset,
  type Result,
  type ValuesOf,
} from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta, EXPECTED_PRESET_SLUGS } from "./meta.ts"
import {
  countGraphemes,
  STRIKETHROUGH_MARK,
  styleText,
  toPlainText,
  type StyleId,
} from "./styles.ts"

type FancyValues = ValuesOf<typeof meta.fields>
type PresetExtras = {
  readonly defaults?: Partial<FancyValues>
  readonly locked?: Partial<FancyValues>
}

interface InventoryRow {
  readonly slug: string
  readonly name: string
  readonly alsoIn: ReadonlyArray<"social">
  readonly locked: Partial<FancyValues> | undefined
  readonly defaultText: string
}

const INVENTORY: ReadonlyArray<InventoryRow> = [
  {
    slug: "bold-text-generator",
    name: "Bold Text Generator",
    alsoIn: ["social"],
    locked: { style: "bold" },
    defaultText: "Hello, world!",
  },
  {
    slug: "bubble-text",
    name: "Bubble Text",
    alsoIn: ["social"],
    locked: { style: "circled" },
    defaultText: "Hello 2026",
  },
  {
    slug: "cursive-text-generator",
    name: "Cursive Text Generator",
    alsoIn: ["social"],
    locked: { style: "script" },
    defaultText: "Hello",
  },
  {
    slug: "fancy-text-generator",
    name: "Fancy Text Generator",
    alsoIn: ["social"],
    locked: undefined,
    defaultText: "Hello, world!",
  },
  {
    slug: "fancy-to-plain-text",
    name: "Fancy Text to Plain Text",
    alsoIn: [],
    locked: { dir: "plain" },
    defaultText: "𝐅𝐚𝐧𝐜𝐲 𝐭𝐞𝐱𝐭",
  },
  {
    slug: "italic-text-generator",
    name: "Italic Text Generator",
    alsoIn: ["social"],
    locked: { style: "italic" },
    defaultText: "Hello",
  },
  {
    slug: "small-caps-text",
    name: "Small Caps Text",
    alsoIn: ["social"],
    locked: { style: "small-caps" },
    defaultText: "Small Caps",
  },
  {
    slug: "strikethrough-text",
    name: "Strikethrough Text",
    alsoIn: ["social"],
    locked: { style: "strikethrough" },
    defaultText: "Strikethrough",
  },
  {
    slug: "upside-down-text",
    name: "Upside Down Text",
    alsoIn: ["social"],
    locked: { style: "upside-down" },
    defaultText: "Hello",
  },
]

const CHARACTER_STYLES = [
  "bold",
  "italic",
  "bold-italic",
  "script",
  "bold-script",
  "circled",
  "small-caps",
] as const satisfies ReadonlyArray<StyleId>

const extrasOf = (preset: Preset<FancyValues>): PresetExtras => {
  const extras: { defaults?: Partial<FancyValues>; locked?: Partial<FancyValues> } = {}
  if ("defaults" in preset) extras.defaults = preset.defaults
  if ("locked" in preset) extras.locked = preset.locked
  return extras
}

const presetOf = (slug: string): Preset<FancyValues> => {
  const preset = meta.presets.find((candidate) => candidate.slug === slug)
  if (preset === undefined) throw new Error(`Missing preset ${slug}`)
  return preset
}

const presetValues = (slug: string): FancyValues => {
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  const extras = extrasOf(presetOf(slug))
  Object.assign(raw, extras.defaults, extras.locked)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const firstBlock = (result: Result): Block => {
  const block = result.blocks[0]
  if (block === undefined) throw new Error("the result has no blocks")
  return block
}

const noticeOf = (result: Result): Extract<Block, { kind: "notice" }> => {
  const block = firstBlock(result)
  if (block.kind !== "notice") throw new Error(`the first block is ${block.kind}, not a notice`)
  return block
}

const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u
const isWellFormed = (value: string): boolean => !LONE_SURROGATE.test(value)

describe("fancy-text metadata", () => {
  it("declares a deterministic split-text compute implementation", () => {
    expect(meta.id).toBe("fancy-text")
    expect(meta.kind).toBe("compute")
    expect(meta.layout).toBe("split-text")
    expect(meta.icon).toBe("type")
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text"])
    expect(definition.meta).toBe(meta)
    expect(definition.compute).toBeTypeOf("function")
  })

  it("declares the shared text, style and direction fields", () => {
    expect(Object.keys(meta.fields)).toEqual(["text", "style", "dir"])
    const text = meta.fields.text
    expect(text.type).toBe("text")
    expect(text.primary).toBe(true)
    expect(text.multiline).toBe(true)
    expect(text.acceptFiles).toEqual([".txt"])

    const style = meta.fields.style
    expect(style.type).toBe("choice")
    if (style.type !== "choice") throw new Error("style is not a choice")
    expect(style.default).toBe("bold")
    expect(style.options.map((option) => option.value)).toEqual([
      "bold",
      "italic",
      "bold-italic",
      "script",
      "bold-script",
      "circled",
      "small-caps",
      "strikethrough",
      "upside-down",
    ])
    expect(style.options.map((option) => option.label)).toEqual([
      "Bold",
      "Italic",
      "Bold italic",
      "Cursive script",
      "Bold script",
      "Bubble circles",
      "Small caps",
      "Strikethrough",
      "Upside down",
    ])
    expect(style.visibleWhen).toEqual({ field: "dir", is: ["fancy"] })

    const dir = meta.fields.dir
    expect(dir.type).toBe("choice")
    if (dir.type !== "choice") throw new Error("dir is not a choice")
    expect(dir.default).toBe("fancy")
    expect(dir.options.map((option) => option.value)).toEqual(["fancy", "plain"])
  })

  it("ships exactly the nine inventory presets, names, categories and alsoIn values", () => {
    expect(meta.presets).toHaveLength(9)
    expect(meta.presets.map((preset) => preset.slug)).toEqual([...EXPECTED_PRESET_SLUGS])
    for (const row of INVENTORY) {
      const preset = presetOf(row.slug)
      expect(preset.name).toBe(row.name)
      expect(preset.category).toBe("text")
      expect("alsoIn" in preset ? preset.alsoIn : undefined).toEqual(
        row.alsoIn.length === 0 ? undefined : row.alsoIn,
      )
      expect(extrasOf(preset).defaults).toEqual({ text: row.defaultText })
      expect(extrasOf(preset).locked).toEqual(row.locked)
    }
  })

  it("locks only one style, or plain direction on the cleanup page", () => {
    for (const preset of meta.presets) {
      const locked = extrasOf(preset).locked
      if (locked === undefined) continue
      expect(Object.keys(locked).length).toBe(1)
      const [key, value] = Object.entries(locked)[0] ?? []
      expect(["style", "dir"]).toContain(key)
      if (key === "style") {
        const style = meta.fields.style
        if (style.type !== "choice") throw new Error("style is not a choice")
        expect(style.options.some((option) => option.value === value)).toBe(true)
      }
      if (key === "dir") expect(value).toBe("plain")
    }
    expect(extrasOf(presetOf("fancy-text-generator")).locked).toBeUndefined()
  })

  it("keeps every description, keyword list, how-to and FAQ within the copy contract", () => {
    const names = new Set<string>()
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.copy.howTo?.length ?? 0).toBeLessThanOrEqual(5)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.faq.every((item) => item.q.length > 0 && item.a.length > 0)).toBe(true)
      expect(preset.copy.example?.length ?? 0).toBeGreaterThan(0)
      expect(names.has(preset.name)).toBe(false)
      names.add(preset.name)
    }
  })
})

describe("fancy-text Unicode maps", () => {
  it("maps the mathematical bold and italic alphabets", () => {
    expect(styleText("Bold 123", "bold")).toBe("𝐁𝐨𝐥𝐝 𝟏𝟐𝟑")
    expect(styleText("Italic", "italic")).toBe("𝐼𝑡𝑎𝑙𝑖𝑐")
    expect(styleText("hi", "italic")).toBe("ℎ𝑖")
    expect(styleText("BI", "bold-italic")).toBe("𝑩𝑰")
    expect(styleText("Script", "bold-script")).toBe("𝓢𝓬𝓻𝓲𝓹𝓽")
  })

  it("maps the script alphabet including its letterlike holes", () => {
    expect(styleText("Cursive", "script")).toBe("𝒞𝓊𝓇𝓈𝒾𝓋ℯ")
    expect(styleText("BEFHILMR", "script")).toBe("ℬℰℱℋℐℒℳℛ")
    expect(styleText("ego", "script")).toBe("ℯℊℴ")
  })

  it("maps bubble letters and circled digits", () => {
    expect(styleText("Bubble 42", "circled")).toBe("Ⓑⓤⓑⓑⓛⓔ ④②")
    expect(styleText("09", "circled")).toBe("⓪⑨")
  })

  it("maps small caps for both cases and keeps its one plain letter", () => {
    expect(styleText("Small Caps", "small-caps")).toBe("ꜱᴍᴀʟʟ ᴄᴀᴘꜱ")
    expect(styleText("SMALL CAPS", "small-caps")).toBe("ꜱᴍᴀʟʟ ᴄᴀᴘꜱ")
    expect(styleText("q", "small-caps")).toBe("ꞯ")
    expect(styleText("x", "small-caps")).toBe("x")
  })

  it("appends one combining strikethrough mark to every grapheme", () => {
    expect(styleText("Hi", "strikethrough")).toBe(`H${STRIKETHROUGH_MARK}i${STRIKETHROUGH_MARK}`)
    expect(styleText("a\nb", "strikethrough")).toBe(
      `a${STRIKETHROUGH_MARK}\nb${STRIKETHROUGH_MARK}`,
    )
    const family = "👨‍👩‍👧‍👦"
    expect(styleText(family, "strikethrough")).toBe(`${family}${STRIKETHROUGH_MARK}`)
    expect(countGraphemes(styleText("A😀", "strikethrough"))).toBe(2)
  })

  it("flips letters, preserves digits and punctuation, and reverses each line", () => {
    expect(styleText("Hello", "upside-down")).toBe("ollǝH")
    expect(styleText("upside down", "upside-down")).toBe("uʍop ǝpᴉsdn")
    expect(styleText("Bold Text", "upside-down")).toBe("ʇxǝ⊥ plo𐐒")
    expect(styleText("Hi!", "upside-down")).toBe("!ᴉH")
    expect(styleText("12", "upside-down")).toBe("21")
    expect(styleText("ab\ncd", "upside-down")).toBe("qɐ\npɔ")
  })

  it("round-trips every character style through plain normalization", () => {
    const sample = "A😀𐐀é!"
    for (const style of CHARACTER_STYLES) {
      const styled = styleText(sample, style)
      const expected = style === "small-caps" ? "a😀𐐀é!" : sample
      expect(toPlainText(styled)).toBe(expected)
      expect(isWellFormed(styled)).toBe(true)
    }
    expect(toPlainText(styleText(sample, "strikethrough"))).toBe(sample)
    expect(toPlainText(styleText(sample, "upside-down"))).toBe(sample)
  })

  it("decodes every mapped ASCII letter and digit in one pass", () => {
    const input = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
    for (const style of CHARACTER_STYLES) {
      const expected = style === "small-caps" ? input.toLowerCase() : input
      expect(toPlainText(styleText(input, style))).toBe(expected)
      expect(isWellFormed(styleText(input, style))).toBe(true)
    }
  })

  it("recognises mixed styles and removes combining strikethrough marks", () => {
    expect(toPlainText("𝐁𝓸ⓛᴅ")).toBe("Bold")
    expect(toPlainText(`H${STRIKETHROUGH_MARK}i${STRIKETHROUGH_MARK}`)).toBe("Hi")
    expect(toPlainText(`  ${STRIKETHROUGH_MARK}`)).toBe("  ")
  })

  it("detects upside-down text, restores order and is idempotent", () => {
    expect(toPlainText("uʍop ǝpᴉsdn")).toBe("upside down")
    expect(toPlainText("ollǝH")).toBe("Hello")
    expect(toPlainText("ʇxǝʇ")).toBe("text")
    const plain = toPlainText("𝐅𝐚𝐧𝐜𝐲 𝓽𝓮𝔁𝓽")
    expect(plain).toBe("Fancy text")
    expect(toPlainText(plain)).toBe(plain)
    expect(toPlainText("ppqqbbdd")).toBe("ppqqbbdd")
    expect(toPlainText("ʞ")).toBe("k")
    expect(toPlainText("")).toBe("")
  })

  it("leaves emoji, astral letters and lone surrogates intact", () => {
    const sample = "A😀𐐀é!"
    for (const style of ["bold", "circled", "strikethrough", "upside-down"] as const) {
      const styled = styleText(sample, style)
      expect(isWellFormed(styled)).toBe(true)
      expect(Array.from(styled)).toContain("😀")
      expect(Array.from(styled)).toContain("𐐀")
    }
    expect(styleText("😀", "bold")).toBe("😀")
    expect(styleText("𐐀", "bold")).toBe("𐐀")
    expect(styleText("\ud800", "bold")).toBe("\ud800")
    expect(toPlainText("\ud800")).toBe("\ud800")
  })

  it("keeps deterministic output for repeated runs", () => {
    const input = "Fancy text 😀"
    for (const style of CHARACTER_STYLES) {
      expect(styleText(input, style)).toBe(styleText(input, style))
    }
    expect(styleText(input, "strikethrough")).toBe(styleText(input, "strikethrough"))
    expect(styleText(input, "upside-down")).toBe(styleText(input, "upside-down"))
    expect(toPlainText(input)).toBe(toPlainText(input))
  })
})

describe("fancy-text preset defaults", () => {
  const results = runPresetDefaults(definition)

  it("runs all nine presets without an error notice", () => {
    expect(results).toHaveLength(9)
    for (const result of results) {
      expect(result.blocks.some((block) => block.kind === "notice" && block.tone === "error")).toBe(
        false,
      )
      expect(firstBlock(result).kind).toBe("code")
    }
  })

  it("returns the promised default answer for every preset", () => {
    for (const [index, row] of INVENTORY.entries()) {
      const result = results[index]
      if (result === undefined) throw new Error(`missing result for ${row.slug}`)
      const values = presetValues(row.slug)
      const expected =
        values.dir === "plain" ? toPlainText(values.text) : styleText(values.text, values.style)
      expect(result.primaryText).toBe(expected)
    }
    expect(results[0]?.primaryText).toBe("𝐇𝐞𝐥𝐥𝐨, 𝐰𝐨𝐫𝐥𝐝!")
    expect(results[1]?.primaryText).toBe("Ⓗⓔⓛⓛⓞ ②⓪②⑥")
    expect(results[2]?.primaryText).toBe("ℋℯ𝓁𝓁ℴ")
    expect(results[3]?.primaryText).toBe("𝐇𝐞𝐥𝐥𝐨, 𝐰𝐨𝐫𝐥𝐝!")
    expect(results[4]?.primaryText).toBe("Fancy text")
    expect(results[5]?.primaryText).toBe("𝐻𝑒𝑙𝑙𝑜")
    expect(results[6]?.primaryText).toBe("ꜱᴍᴀʟʟ ᴄᴀᴘꜱ")
    expect(results[7]?.primaryText).toBe(
      `S${STRIKETHROUGH_MARK}t${STRIKETHROUGH_MARK}r${STRIKETHROUGH_MARK}i${STRIKETHROUGH_MARK}k${STRIKETHROUGH_MARK}e${STRIKETHROUGH_MARK}t${STRIKETHROUGH_MARK}h${STRIKETHROUGH_MARK}r${STRIKETHROUGH_MARK}o${STRIKETHROUGH_MARK}u${STRIKETHROUGH_MARK}g${STRIKETHROUGH_MARK}h${STRIKETHROUGH_MARK}`,
    )
    expect(results[8]?.primaryText).toBe("ollǝH")
  })
})

describe("fancy-text compute", () => {
  it("returns the styled text as the first code block", () => {
    const result = computeWith(definition, { text: "Hi", style: "bold", dir: "fancy" })
    expect(result.primaryText).toBe("𝐇𝐢")
    const block = firstBlock(result)
    expect(block.kind).toBe("code")
    if (block.kind !== "code") throw new Error("the first block is not code")
    expect(block.code).toBe("𝐇𝐢")
    expect(block.fileName).toBe("bold.txt")
    expect(result.blocks.some((candidate) => candidate.kind === "stats")).toBe(true)
  })

  it("cleans styled text when direction is plain", () => {
    const result = computeWith(definition, {
      text: "𝐅𝐚𝐧𝐜𝐲 𝐭𝐞𝐱𝐭",
      dir: "plain",
    })
    expect(result.primaryText).toBe("Fancy text")
    const block = firstBlock(result)
    expect(block.kind).toBe("code")
    if (block.kind !== "code") throw new Error("the first block is not code")
    expect(block.fileName).toBe("plain-text.txt")
    expect(result.blocks).toContainEqual({
      kind: "stats",
      items: [
        { label: "Direction", value: "Plain" },
        { label: "Style", value: "Plain text" },
        { label: "Characters", value: "10 → 10" },
      ],
    })
  })

  it("reports an empty input as a notice instead of an answer", () => {
    for (const dir of ["fancy", "plain"] as const) {
      const result = computeWith(definition, { text: "", dir })
      expect(result.primaryText).toBeUndefined()
      expect(noticeOf(result).tone).toBe("error")
      expect(noticeOf(result).title.length).toBeGreaterThan(0)
    }
  })

  it("is deterministic for the same text and style", () => {
    const first = computeWith(definition, {
      text: "Hello, world! 😀",
      style: "script",
      dir: "fancy",
    })
    const second = computeWith(definition, {
      text: "Hello, world! 😀",
      style: "script",
      dir: "fancy",
    })
    expect(first).toEqual(second)
  })
})
