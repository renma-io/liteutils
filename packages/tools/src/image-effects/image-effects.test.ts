import { describe, expect, it } from "vitest"
import { decodeValues } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import {
  applyEffect,
  boxBlur,
  duotoneColors,
  effectLabel,
  effectOutputName,
  FILM_GRAIN_SEED,
  type EffectName,
  type ImageEffectValues,
} from "./effects.ts"

type Preset = (typeof meta.presets)[number]

interface PresetExtras {
  readonly defaults?: Partial<ImageEffectValues>
  readonly locked?: Partial<ImageEffectValues>
}

/** The const-heavy preset tuple narrows away optional keys; read them by name. */
const extrasOf = (preset: Preset): PresetExtras => {
  const extras: {
    defaults?: Partial<ImageEffectValues>
    locked?: Partial<ImageEffectValues>
  } = {}
  if ("defaults" in preset) extras.defaults = preset.defaults
  if ("locked" in preset) extras.locked = preset.locked
  return extras
}

const INVENTORY: ReadonlyArray<
  readonly [slug: string, name: string, effect: EffectName | undefined]
> = [
  ["blur-image", "Blur Image", "blur"],
  ["colorize-image", "Colorize Image", "colorize"],
  ["duotone-generator", "Duotone Effect", "duotone"],
  ["edge-detection", "Edge Detection", "edges"],
  ["emboss-image", "Emboss Effect", "emboss"],
  ["film-grain", "Film Grain", "grain"],
  ["gamma-correction", "Gamma Correction", "gamma"],
  ["grayscale-image", "Grayscale Image", "grayscale"],
  ["halftone-generator", "Halftone Generator", "halftone"],
  ["hue-shift", "Hue Shift", "hue-saturation"],
  ["image-effects", "Image Effects", undefined],
  ["image-filters", "Image Filters", undefined],
  ["invert-image", "Invert Colors", "invert"],
  ["photo-to-sketch", "Photo to Pencil Sketch", "sketch"],
  ["pixel-art-maker", "Pixelate Image", "pixelate"],
  ["posterize-image", "Posterize Image", "posterize"],
  ["sepia-filter", "Sepia Filter", "sepia"],
  ["sharpen-image", "Sharpen Image", "sharpen"],
  ["solarize-image", "Solarize", "solarize"],
  ["threshold-image", "Black & White Threshold", "threshold"],
  ["vignette-effect", "Vignette", "vignette"],
]

const pixels = (...values: ReadonlyArray<number>): Uint8ClampedArray =>
  Uint8ClampedArray.from(values)

const presetValues = (preset: Preset): ImageEffectValues => {
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  const extras = extrasOf(preset)
  Object.assign(raw, extras.defaults, extras.locked)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const valuesFor = (
  effect: EffectName,
  overrides: Partial<ImageEffectValues> = {},
): ImageEffectValues => {
  const decoded = decodeValues(meta.fields, { effect, ...overrides })
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

/** A 4 × 4 image with varied hue, tone and alpha for the default-path sweep. */
const fixture = (): Uint8ClampedArray => {
  const data = new Uint8ClampedArray(4 * 4 * 4)
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 4; x += 1) {
      const offset = (y * 4 + x) * 4
      data[offset] = 10 + x * 60
      data[offset + 1] = 20 + y * 60
      data[offset + 2] = 30 + (x + y) * 30
      data[offset + 3] = 255
    }
  }
  return data
}

describe("image-effects metadata", () => {
  it("declares the job contract for one image in and one image out", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Apply effect")
    expect(definition.inspect).toBeTypeOf("function")
  })

  it("ships exactly the twenty inventory presets with their names and locks", () => {
    expect(meta.presets).toHaveLength(21)
    expect(meta.presets.map((preset) => [preset.slug, preset.name])).toEqual(
      INVENTORY.map(([slug, name]) => [slug, name]),
    )
    for (const [index, preset] of meta.presets.entries()) {
      const expectedEffect = INVENTORY[index]?.[2]
      const extras = extrasOf(preset)
      expect(preset.category).toBe("images")
      expect("alsoIn" in preset).toBe(false)
      expect(extras.locked).toEqual(
        expectedEffect === undefined ? undefined : { effect: expectedEffect },
      )
      expect(extras.defaults?.effect).toBeUndefined()
    }
  })

  it("keeps every preset description, keyword list, how-to and FAQ within the copy contract", () => {
    const names = new Set<string>()
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.copy.howTo?.length ?? 0).toBeLessThanOrEqual(5)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.faq.every((item) => item.q.length > 0 && item.a.length > 0)).toBe(true)
      expect(names.has(preset.name)).toBe(false)
      names.add(preset.name)
    }
  })

  it("labels and suffixes an output for every effect", () => {
    expect(effectLabel("blur")).toBe("Blur")
    expect(effectLabel("threshold")).toBe("Black and white")
    expect(effectOutputName("photo.png", "blur")).toBe("photo-blur.png")
    expect(effectOutputName("archive.tar.jpg", "hue-saturation")).toBe("archive.tar-hue.png")
    expect(effectOutputName("no-extension", "sepia")).toBe("no-extension-sepia.png")
    expect(FILM_GRAIN_SEED).toBe(0x9e3779b9)
  })
})

describe("image-effects default paths", () => {
  for (const [index, preset] of meta.presets.entries()) {
    it(`${preset.slug} changes pixels from its decoded defaults`, () => {
      const values = presetValues(preset)
      expect(values.effect).toBe(INVENTORY[index]?.[2] ?? "blur")
      const data = fixture()
      const before = Uint8ClampedArray.from(data)
      applyEffect(data, 4, 4, values)
      expect(data).toHaveLength(before.length)
      expect(data).not.toEqual(before)
    })
  }
})

describe("image-effects algorithms", () => {
  it("blurs with a clamped separable box window", () => {
    const data = pixels(0, 0, 0, 255, 90, 90, 90, 255, 0, 0, 0, 255)
    boxBlur(data, 3, 1, 1)
    expect([...data]).toEqual([30, 30, 30, 255, 30, 30, 30, 255, 30, 30, 30, 255])
    boxBlur(data, 3, 1, 0)
    expect([...data]).toEqual([30, 30, 30, 255, 30, 30, 30, 255, 30, 30, 30, 255])
  })

  it("colorizes a greyscale tone onto one tint", () => {
    const data = pixels(128, 128, 128, 255)
    applyEffect(data, 1, 1, valuesFor("colorize", { tint: "#FF0000", amount: 100 }))
    expect([...data]).toEqual([128, 0, 0, 255])
  })

  it("maps black and white duotone ends onto the chosen colours", () => {
    const values = valuesFor("duotone", { darkColor: "#102030", lightColor: "#E0C080" })
    expect(duotoneColors(values)).toEqual({
      dark: { r: 0x10, g: 0x20, b: 0x30 },
      light: { r: 0xe0, g: 0xc0, b: 0x80 },
    })
    const data = pixels(0, 0, 0, 255, 255, 255, 255, 255)
    applyEffect(data, 2, 1, values)
    expect([...data]).toEqual([0x10, 0x20, 0x30, 255, 0xe0, 0xc0, 0x80, 255])
  })

  it("leaves a uniform frame white for edge detection", () => {
    const uniformPixel = [120, 120, 120, 255] as const
    const uniform = Uint8ClampedArray.from(Array.from({ length: 9 }, () => uniformPixel).flat())
    applyEffect(uniform, 3, 3, valuesFor("edges", { amount: 100 }))
    expect([...uniform]).toEqual(Array.from({ length: 3 * 3 * 4 }, () => 255))

    const stepRow = [0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255] as const
    const step = Uint8ClampedArray.from(Array.from({ length: 3 }, () => stepRow).flat())
    applyEffect(step, 3, 3, valuesFor("edges", { amount: 100 }))
    expect(step[16]).toBeLessThan(255)
    expect(step[16]).toBe(step[17])
    expect(step[17]).toBe(step[18])
  })

  it("embosses a flat tone to neutral grey and keeps a zero-sum kernel", () => {
    const data = pixels(
      100,
      100,
      100,
      255,
      100,
      100,
      100,
      255,
      100,
      100,
      100,
      255,
      100,
      100,
      100,
      255,
    )
    applyEffect(data, 2, 2, valuesFor("emboss", { amount: 80 }))
    expect([...data]).toEqual([
      128, 128, 128, 255, 128, 128, 128, 255, 128, 128, 128, 255, 128, 128, 128, 255,
    ])
  })

  it("adds repeatable monochrome grain from the fixed seed", () => {
    const left = fixture()
    const right = fixture()
    const reference = fixture()
    const values = valuesFor("grain", { amount: 100 })
    applyEffect(left, 4, 4, values)
    applyEffect(right, 4, 4, values)
    expect(left).toEqual(right)
    expect(left[0]).not.toBe(reference[0])
    expect((left[0] ?? 0) - (reference[0] ?? 0)).toBe((left[1] ?? 0) - (reference[1] ?? 0))
    expect((left[1] ?? 0) - (reference[1] ?? 0)).toBe((left[2] ?? 0) - (reference[2] ?? 0))
    expect(left[3]).toBe(255)
  })

  it("applies a gamma curve with black and white fixed", () => {
    const data = pixels(0, 0, 0, 255, 64, 64, 64, 255, 255, 255, 255, 255)
    applyEffect(data, 3, 1, valuesFor("gamma", { gamma: 2 }))
    expect([...data]).toEqual([0, 0, 0, 255, 128, 128, 128, 255, 255, 255, 255, 255])

    const lower = pixels(64, 64, 64, 255)
    applyEffect(lower, 1, 1, valuesFor("gamma", { gamma: 0.5 }))
    expect(lower[0]).toBe(16)
  })

  it("converts to Rec. 709 luminance for grayscale", () => {
    const data = pixels(255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255)
    applyEffect(data, 3, 1, valuesFor("grayscale", { amount: 100 }))
    expect([...data]).toEqual([54, 54, 54, 255, 182, 182, 182, 255, 18, 18, 18, 255])
  })

  it("builds a two-tone halftone screen and keeps the alpha channel", () => {
    const data = fixture()
    const alphas = [...data].filter((_, index) => index % 4 === 3)
    applyEffect(data, 4, 4, valuesFor("halftone", { dotSize: 4, angle: 0 }))
    const channels = [...data].filter((_, index) => index % 4 !== 3)
    expect(new Set(channels)).toEqual(new Set([0, 255]))
    expect(channels.some((value) => value === 0)).toBe(true)
    expect(channels.some((value) => value === 255)).toBe(true)
    expect([...data].filter((_, index) => index % 4 === 3)).toEqual(alphas)
  })

  it("rotates hue and scales saturation in HSL", () => {
    const red = pixels(255, 0, 0, 255)
    applyEffect(red, 1, 1, valuesFor("hue-saturation", { hue: 120, saturation: 100 }))
    expect([...red]).toEqual([0, 255, 0, 255])

    const grey = pixels(255, 0, 0, 255)
    applyEffect(grey, 1, 1, valuesFor("hue-saturation", { hue: 0, saturation: 0 }))
    expect([...grey]).toEqual([128, 128, 128, 255])
  })

  it("inverts fully or by a percentage", () => {
    const full = pixels(10, 20, 30, 255)
    applyEffect(full, 1, 1, valuesFor("invert", { amount: 100 }))
    expect([...full]).toEqual([245, 235, 225, 255])

    const half = pixels(10, 20, 30, 255)
    applyEffect(half, 1, 1, valuesFor("invert", { amount: 50 }))
    expect([...half]).toEqual([128, 128, 128, 255])
    expect(half[3]).toBe(255)
  })

  it("turns a flat tone white for the pencil sketch", () => {
    const data = pixels(
      100,
      100,
      100,
      255,
      100,
      100,
      100,
      255,
      100,
      100,
      100,
      255,
      100,
      100,
      100,
      255,
    )
    applyEffect(data, 2, 2, valuesFor("sketch", { amount: 100 }))
    expect([...data]).toEqual([
      255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255,
    ])

    const none = fixture()
    applyEffect(none, 4, 4, valuesFor("sketch", { amount: 0 }))
    expect([...new Set([...none].filter((_, index) => index % 4 !== 3))]).toEqual([255])
  })

  it("pixelates square blocks by their average colour", () => {
    const data = pixels(0, 0, 0, 255, 60, 60, 60, 255, 100, 100, 100, 255, 160, 160, 160, 255)
    applyEffect(data, 4, 1, valuesFor("pixelate", { blockSize: 2 }))
    expect([...data]).toEqual([
      30, 30, 30, 255, 30, 30, 30, 255, 130, 130, 130, 255, 130, 130, 130, 255,
    ])
  })

  it("posterizes each channel into the requested levels", () => {
    const data = pixels(0, 0, 0, 255, 100, 100, 100, 255, 200, 200, 200, 255, 255, 255, 255, 255)
    applyEffect(data, 4, 1, valuesFor("posterize", { levels: 2 }))
    expect([...data]).toEqual([0, 0, 0, 255, 0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255])
  })

  it("applies the sepia matrix and mixes back to the source", () => {
    const full = pixels(255, 0, 0, 255)
    applyEffect(full, 1, 1, valuesFor("sepia", { amount: 100 }))
    expect([...full]).toEqual([100, 89, 69, 255])

    const none = pixels(255, 0, 0, 255)
    applyEffect(none, 1, 1, valuesFor("sepia", { amount: 0 }))
    expect([...none]).toEqual([255, 0, 0, 255])
  })

  it("sharpens local contrast without changing a flat field", () => {
    const flat = pixels(100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100, 255)
    applyEffect(flat, 3, 1, valuesFor("sharpen", { amount: 100 }))
    expect([...flat]).toEqual([100, 100, 100, 255, 100, 100, 100, 255, 100, 100, 100, 255])

    const impulse = pixels(
      0,
      0,
      0,
      255,
      0,
      0,
      0,
      255,
      100,
      100,
      100,
      255,
      0,
      0,
      0,
      255,
      0,
      0,
      0,
      255,
    )
    applyEffect(impulse, 5, 1, valuesFor("sharpen", { amount: 100 }))
    expect(impulse[8]).toBe(255)
    expect(impulse[3]).toBe(255)
  })

  it("inverts only tones above the solarize threshold", () => {
    const data = pixels(50, 50, 50, 255, 150, 150, 150, 255, 250, 250, 250, 255)
    applyEffect(data, 3, 1, valuesFor("solarize", { threshold: 100 }))
    expect([...data]).toEqual([50, 50, 50, 255, 105, 105, 105, 255, 5, 5, 5, 255])
  })

  it("splits black and white at the chosen threshold", () => {
    const data = pixels(127, 127, 127, 255, 128, 128, 128, 255)
    applyEffect(data, 2, 1, valuesFor("threshold", { threshold: 128 }))
    expect([...data]).toEqual([0, 0, 0, 255, 255, 255, 255, 255])
  })

  it("darkens corners for a vignette and leaves the centre alone", () => {
    const grey = [200, 200, 200, 255] as const
    const data = Uint8ClampedArray.from(Array.from({ length: 25 }, () => grey).flat())
    applyEffect(data, 5, 5, valuesFor("vignette", { amount: 100 }))
    expect(data[0]).toBeLessThan(200)
    expect(data[(2 * 5 + 2) * 4]).toBe(200)
    expect(data[3]).toBe(255)

    const none = Uint8ClampedArray.from(Array.from({ length: 25 }, () => grey).flat())
    applyEffect(none, 5, 5, valuesFor("vignette", { amount: 0 }))
    expect([...none]).toEqual(Array.from({ length: 25 }, () => grey).flat())
  })
})

describe("image-effects edge cases", () => {
  it("ignores empty frames and short buffers", () => {
    const data = new Uint8ClampedArray()
    for (const [, , effect] of INVENTORY) {
      const values = valuesFor(effect ?? "blur")
      expect(() => applyEffect(data, 0, 0, values)).not.toThrow()
      expect(() => applyEffect(data, 2, 2, values)).not.toThrow()
    }
    expect(data).toHaveLength(0)
  })

  it("runs every effect on a single pixel without losing alpha", () => {
    for (const [slug, , effect] of INVENTORY) {
      const values = presetValues(
        meta.presets.find((preset) => preset.slug === slug) ?? meta.presets[0],
      )
      const data = pixels(100, 150, 200, 77)
      applyEffect(data, 1, 1, values)
      expect(data).toHaveLength(4)
      expect(data[3], slug).toBe(77)
      expect(data.every((value) => Number.isFinite(value))).toBe(true)
      expect(values.effect).toBe(effect ?? "blur")
    }
  })

  it("clamps strength to zero for blended effects", () => {
    for (const effect of [
      "colorize",
      "grain",
      "grayscale",
      "invert",
      "sepia",
      "sharpen",
      "vignette",
    ] as const) {
      const data = fixture()
      applyEffect(data, 4, 4, valuesFor(effect, { amount: 0 }))
      expect(data, effect).toEqual(fixture())
    }
  })

  it("clamps the extreme control values the fields allow", () => {
    const cases: ReadonlyArray<readonly [EffectName, Partial<ImageEffectValues>]> = [
      ["blur", { radius: 50 }],
      ["edges", { amount: 0 }],
      ["emboss", { amount: 100 }],
      ["gamma", { gamma: 0.2 }],
      ["gamma", { gamma: 3 }],
      ["hue-saturation", { hue: -180, saturation: 200 }],
      ["hue-saturation", { hue: 180, saturation: 0 }],
      ["posterize", { levels: 2 }],
      ["posterize", { levels: 16 }],
      ["pixelate", { blockSize: 64 }],
      ["halftone", { dotSize: 2, angle: -90 }],
      ["halftone", { dotSize: 32, angle: 90 }],
      ["solarize", { threshold: 0 }],
      ["solarize", { threshold: 255 }],
      ["threshold", { threshold: 0 }],
      ["threshold", { threshold: 255 }],
    ]
    for (const [effect, overrides] of cases) {
      const data = fixture()
      expect(() => applyEffect(data, 4, 4, valuesFor(effect, overrides)), effect).not.toThrow()
      expect(data).toHaveLength(64)
    }
  })

  it("keeps all effects deterministic across repeated runs", () => {
    for (const preset of meta.presets) {
      const left = fixture()
      const right = fixture()
      applyEffect(left, 4, 4, presetValues(preset))
      applyEffect(right, 4, 4, presetValues(preset))
      expect(left, preset.slug).toEqual(right)
    }
  })
})
