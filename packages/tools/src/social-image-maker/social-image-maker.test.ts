import { afterEach, describe, expect, it, vi } from "vitest"
import { decodeValues, type Preset, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import {
  backgroundDescription,
  drawSocialImage,
  gradientLine,
  imagePlacement,
  paintBackground,
  socialOutputName,
  typeMetrics,
  wrapText,
} from "./render.ts"

type SocialValues = ValuesOf<typeof meta.fields>
type PresetExtras = {
  defaults?: Partial<SocialValues>
  locked?: Partial<SocialValues>
}

interface InventoryRow {
  readonly slug: string
  readonly name: string
  readonly category: "social" | "developer"
  readonly width: number
  readonly height: number
  readonly locked: boolean
}

const INVENTORY: ReadonlyArray<InventoryRow> = [
  {
    slug: "instagram-post-image",
    name: "Instagram Post (1080×1080)",
    category: "social",
    width: 1080,
    height: 1080,
    locked: true,
  },
  {
    slug: "instagram-story-image",
    name: "Instagram Story (1080×1920)",
    category: "social",
    width: 1080,
    height: 1920,
    locked: true,
  },
  {
    slug: "linkedin-banner-image",
    name: "LinkedIn Banner (1584×396)",
    category: "social",
    width: 1584,
    height: 396,
    locked: true,
  },
  {
    slug: "linkedin-post-image",
    name: "LinkedIn Post (1200×627)",
    category: "social",
    width: 1200,
    height: 627,
    locked: true,
  },
  {
    slug: "og-image-maker",
    name: "Open Graph Image (1200×630)",
    category: "developer",
    width: 1200,
    height: 630,
    locked: true,
  },
  {
    slug: "social-image-maker",
    name: "Social Image Maker",
    category: "social",
    width: 1200,
    height: 630,
    locked: false,
  },
  {
    slug: "x-header-image",
    name: "X / Twitter Header (1500×500)",
    category: "social",
    width: 1500,
    height: 500,
    locked: true,
  },
  {
    slug: "x-post-image",
    name: "X / Twitter Post Image (1600×900)",
    category: "social",
    width: 1600,
    height: 900,
    locked: true,
  },
  {
    slug: "youtube-banner-image",
    name: "YouTube Banner (2560×1440)",
    category: "social",
    width: 2560,
    height: 1440,
    locked: true,
  },
  {
    slug: "youtube-thumbnail-image",
    name: "YouTube Thumbnail (1280×720)",
    category: "social",
    width: 1280,
    height: 720,
    locked: true,
  },
]

/** The const-heavy preset tuple narrows away optional keys; read them by name. */
const extrasOf = (preset: Preset<SocialValues>): PresetExtras => {
  const extras: PresetExtras = {}
  if ("defaults" in preset) extras.defaults = preset.defaults
  if ("locked" in preset) extras.locked = preset.locked
  return extras
}

const presetOf = (slug: string): Preset<SocialValues> => {
  const preset = meta.presets.find((candidate) => candidate.slug === slug)
  if (preset === undefined) throw new Error(`Missing preset ${slug}`)
  return preset
}

const presetValues = (slug: string, overrides: Partial<SocialValues> = {}): SocialValues => {
  const preset = presetOf(slug)
  const extras = extrasOf(preset)
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  Object.assign(raw, extras.defaults, overrides, extras.locked)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const values = (overrides: Partial<SocialValues> = {}): SocialValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const measureText = (value: string): number => value.length * 10

const context = () => ({
  signal: new AbortController().signal,
  progress: () => undefined,
})

interface FakeGradient {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
  readonly stops: Array<{ readonly offset: number; readonly color: string }>
}

interface FakeCalls {
  readonly fills: Array<{
    readonly fillStyle: unknown
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
  }>
  readonly texts: Array<{
    readonly text: string
    readonly x: number
    readonly y: number
    readonly font: string
    readonly fillStyle: string
    readonly align: string
  }>
  readonly draws: Array<ReadonlyArray<unknown>>
  readonly gradients: Array<FakeGradient>
  readonly encodes: Array<{
    readonly mime: string | undefined
    readonly quality: number | undefined
  }>
}

interface FakeCanvas {
  readonly calls: FakeCalls
  readonly context: CanvasRenderingContext2D
  readonly canvas: {
    width: number
    height: number
    getContext: () => CanvasRenderingContext2D
    toBlob: (callback: (blob: Blob | null) => void, mime?: string, quality?: number) => void
  }
}

const installFakeCanvas = (): FakeCanvas => {
  const calls: FakeCalls = { fills: [], texts: [], draws: [], gradients: [], encodes: [] }
  let fillStyle: unknown = ""
  const rendering = {
    get fillStyle() {
      return fillStyle
    },
    set fillStyle(value: unknown) {
      fillStyle = value
    },
    font: "",
    textAlign: "start",
    textBaseline: "alphabetic",
    imageSmoothingEnabled: false,
    imageSmoothingQuality: "low",
    fillRect(x: number, y: number, width: number, height: number) {
      calls.fills.push({ fillStyle, x, y, width, height })
    },
    fillText(text: string, x: number, y: number) {
      calls.texts.push({
        text,
        x,
        y,
        font: rendering.font,
        fillStyle: String(fillStyle),
        align: rendering.textAlign,
      })
    },
    measureText(text: string) {
      return { width: text.length * 10 } as TextMetrics
    },
    createLinearGradient(x0: number, y0: number, x1: number, y1: number) {
      const gradient: FakeGradient = { x0, y0, x1, y1, stops: [] }
      calls.gradients.push(gradient)
      return {
        ...gradient,
        addColorStop(offset: number, color: string) {
          gradient.stops.push({ offset, color })
        },
      }
    },
    drawImage(...args: ReadonlyArray<unknown>) {
      calls.draws.push(args)
    },
  }
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => rendering as unknown as CanvasRenderingContext2D,
    toBlob: (callback: (blob: Blob | null) => void, mime?: string, quality?: number) => {
      calls.encodes.push({ mime, quality })
      callback(new Blob([new Uint8Array([1, 2, 3])], { type: mime ?? "application/octet-stream" }))
    },
  }
  vi.stubGlobal("document", { createElement: () => canvas })
  return {
    calls,
    context: rendering as unknown as CanvasRenderingContext2D,
    canvas,
  }
}

const installFakeBitmap = (width = 800, height = 800) => {
  const close = vi.fn()
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ width, height, close })),
  )
  return close
}

describe("social-image-maker metadata", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("declares a main-thread job with an optional single image and a PNG output", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
      multiple: false,
      min: 0,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Generate image")
    expect(definition.inspect).toBeTypeOf("function")
  })

  it("ships exactly the ten inventory presets in order with their category and copy", () => {
    expect(meta.presets).toHaveLength(10)
    expect(meta.presets.map((preset) => preset.slug)).toEqual(INVENTORY.map((row) => row.slug))
    for (const [index, preset] of meta.presets.entries()) {
      const row = INVENTORY[index]
      if (row === undefined) throw new Error("inventory row missing")
      expect(preset.name).toBe(row.name)
      expect(preset.category).toBe(row.category)
      expect("alsoIn" in preset).toBe(false)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.copy.howTo?.length ?? 0).toBeLessThanOrEqual(5)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.faq.every((item) => item.q.length > 0 && item.a.length > 0)).toBe(true)
      expect(preset.copy.example?.length ?? 0).toBeGreaterThan(0)
    }
    expect(new Set(meta.presets.map((preset) => preset.name)).size).toBe(10)
  })

  it("locks the exact dimensions on every platform preset and leaves the generic one open", () => {
    for (const row of INVENTORY) {
      const preset = presetOf(row.slug)
      const extras = extrasOf(preset)
      if (row.locked) {
        expect(extras.locked, row.slug).toEqual({ width: row.width, height: row.height })
        expect(presetValues(row.slug), row.slug).toMatchObject({
          width: row.width,
          height: row.height,
        })
      } else {
        expect(extras.locked, row.slug).toBeUndefined()
        expect(presetValues(row.slug), row.slug).toMatchObject({
          width: row.width,
          height: row.height,
        })
      }
    }
  })

  it("keeps the shared defaults and lets only the generic width and height change", () => {
    for (const row of INVENTORY) {
      const decoded = presetValues(row.slug)
      expect(decoded.backgroundStyle).toBe("gradient")
      expect(decoded.fit).toBe("cover")
      expect(decoded.overlay).toBe(35)
      expect(decoded.fontScale).toBe(100)
      expect(decoded.padding).toBe(8)
      expect(decoded.angle).toBe(135)
      expect(decoded.headline.length).toBeGreaterThan(0)
      expect(decoded.subline.length).toBeGreaterThan(0)
      expect(decoded.textColor).toBe("#F4F0E8")
    }
    expect(presetValues("linkedin-banner-image").align).toBe("center")
    expect(presetValues("x-header-image").align).toBe("center")
    expect(presetValues("youtube-banner-image").align).toBe("center")
    expect(presetValues("instagram-post-image").align).toBe("left")
    expect(presetValues("social-image-maker", { width: 640, height: 480 })).toMatchObject({
      width: 640,
      height: 480,
    })
    expect(presetValues("instagram-post-image", { width: 640, height: 480 })).toMatchObject({
      width: 1080,
      height: 1080,
    })
  })

  it("names output files after the preset and keeps a supplied photo stem", () => {
    expect(socialOutputName("instagram-post-image")).toBe("instagram-post-image.png")
    expect(socialOutputName("x-post-image", "sample.png")).toBe("sample-x-post-image.png")
    expect(socialOutputName("social-image-maker", "archive.tar.jpg")).toBe(
      "archive.tar-social-image-maker.png",
    )
  })
})

describe("social-image-maker layout", () => {
  it("covers the frame with a centred crop and contains it without cropping", () => {
    expect(imagePlacement(800, 800, 1200, 630, "cover")).toEqual({
      x: 0,
      y: -285,
      width: 1200,
      height: 1200,
    })
    expect(imagePlacement(800, 800, 1200, 630, "contain")).toEqual({
      x: 285,
      y: 0,
      width: 630,
      height: 630,
    })
    expect(imagePlacement(640, 420, 1080, 1080, "cover")).toEqual({
      x: -283,
      y: 0,
      width: 1646,
      height: 1080,
    })
    expect(imagePlacement(640, 420, 1080, 1080, "contain")).toEqual({
      x: 0,
      y: 186,
      width: 1080,
      height: 709,
    })
  })

  it("wraps words, explicit lines and over-long words", () => {
    expect(wrapText("one two three", 50, measureText)).toEqual(["one", "two", "three"])
    expect(wrapText("one two\nthree four", 100, measureText)).toEqual(["one two", "three four"])
    expect(wrapText("abcdefgh", 30, measureText)).toEqual(["abc", "def", "gh"])
    expect(wrapText("  ", 100, measureText)).toEqual([])
    expect(wrapText("one  two", 100, measureText)).toEqual(["one two"])
  })

  it("computes a CSS-style gradient line through the centre", () => {
    expect(gradientLine(100, 100, 135)).toMatchObject({
      x0: expect.closeTo(0, 6),
      y0: expect.closeTo(0, 6),
      x1: expect.closeTo(100, 6),
      y1: expect.closeTo(100, 6),
    })
    expect(gradientLine(200, 100, 0)).toEqual({ x0: 100, y0: 100, x1: 100, y1: 0 })
  })

  it("sizes type and padding from the shorter side", () => {
    expect(typeMetrics(1200, 630, values())).toMatchObject({
      padding: 50,
      headlineSize: 66,
      sublineSize: 28,
    })
    expect(typeMetrics(1080, 1920, values({ fontScale: 50, padding: 16 }))).toMatchObject({
      padding: 173,
      headlineSize: 57,
    })
  })

  it("paints a solid fill or a two-stop gradient", () => {
    const fake = installFakeCanvas()
    paintBackground(
      fake.context,
      values({ backgroundStyle: "solid", background: "#112233" }),
      120,
      90,
    )
    expect(fake.calls.fills).toEqual([{ fillStyle: "#112233", x: 0, y: 0, width: 120, height: 90 }])

    const gradient = installFakeCanvas()
    paintBackground(
      gradient.context,
      values({ background: "#112233", backgroundEnd: "#AABBCC", angle: 90 }),
      120,
      90,
    )
    expect(gradient.calls.gradients).toHaveLength(1)
    expect(gradient.calls.gradients[0]?.stops).toEqual([
      { offset: 0, color: "#112233" },
      { offset: 1, color: "#AABBCC" },
    ])
    expect(gradient.calls.fills).toHaveLength(1)
    expect(backgroundDescription(values({ backgroundStyle: "solid", background: "#112233" }))).toBe(
      "Solid #112233",
    )
    expect(
      backgroundDescription(values({ background: "#112233", backgroundEnd: "#AABBCC", angle: 90 })),
    ).toBe("Gradient #112233 → #AABBCC at 90°")
  })
})

describe("social-image-maker runs", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("generates an empty-input Instagram post PNG with the locked default size", async () => {
    const fake = installFakeCanvas()
    const decode = vi.fn()
    vi.stubGlobal("createImageBitmap", decode)
    const result = await definition.run(
      {
        files: [],
        values: presetValues("instagram-post-image"),
        presetSlug: "instagram-post-image",
      },
      context(),
    )

    expect(decode).not.toHaveBeenCalled()
    expect(fake.calls.fills[0]).toMatchObject({ x: 0, y: 0, width: 1080, height: 1080 })
    expect(fake.calls.gradients[0]?.stops).toEqual([
      { offset: 0, color: "#1D2B53" },
      { offset: 1, color: "#E76F51" },
    ])
    expect(fake.calls.encodes).toEqual([{ mime: "image/png", quality: undefined }])
    expect(fake.calls.texts.map((entry) => entry.text)).toEqual([
      "New drop, today.",
      "A square post, ready to share.",
    ])
    expect(result.blocks[0]).toMatchObject({
      kind: "file",
      name: "instagram-post-image.png",
      mime: "image/png",
    })
    const file = result.blocks[0]
    if (file?.kind !== "file") throw new Error("expected a file block")
    expect(file.data).toBeInstanceOf(File)
    expect(file.data.type).toBe("image/png")
    expect(file.data.size).toBe(3)
    expect(result.primaryText).toBe(
      "Generated instagram-post-image.png at 1080 × 1080 with a gradient background.",
    )
  })

  it("uses a supplied photo with contain, draws the overlay and closes the bitmap", async () => {
    const fake = installFakeCanvas()
    const close = installFakeBitmap(800, 800)
    const result = await definition.run(
      {
        files: [new File([new Uint8Array([1, 2, 3])], "sample.png", { type: "image/png" })],
        values: presetValues("social-image-maker", { fit: "contain", overlay: 50 }),
        presetSlug: "social-image-maker",
      },
      context(),
    )

    expect(fake.calls.draws).toHaveLength(1)
    expect(fake.calls.draws[0]?.slice(1)).toEqual([285, 0, 630, 630])
    expect(fake.calls.fills.at(-1)?.fillStyle).toBe("rgba(12, 16, 24, 0.5)")
    expect(close).toHaveBeenCalledTimes(1)
    expect(result.blocks[0]).toMatchObject({
      kind: "file",
      name: "sample-social-image-maker.png",
      mime: "image/png",
    })
    expect(result.primaryText).toBe(
      "Generated sample-social-image-maker.png at 1200 × 630 from sample.png with a gradient background.",
    )
  })

  it("wraps a long headline into separate lines inside the side padding", async () => {
    const fake = installFakeCanvas()
    await definition.run(
      {
        files: [],
        values: presetValues("youtube-thumbnail-image", {
          headline:
            "A long headline that has to wrap across several lines because the words keep going well past the width of one full row",
        }),
        presetSlug: "youtube-thumbnail-image",
      },
      context(),
    )

    const headlineLines = fake.calls.texts.filter((entry) => entry.font.startsWith("700 "))
    expect(headlineLines.length).toBeGreaterThan(1)
    expect(headlineLines.every((entry) => entry.text.length * 10 <= 1280 - 2 * 58)).toBe(true)
  })

  it("paints a solid background and omits empty text layers", async () => {
    const fake = installFakeCanvas()
    const result = await definition.run(
      {
        files: [],
        values: presetValues("og-image-maker", {
          backgroundStyle: "solid",
          background: "#112233",
          headline: "",
          subline: "",
        }),
        presetSlug: "og-image-maker",
      },
      context(),
    )

    expect(fake.calls.fills).toEqual([
      { fillStyle: "#112233", x: 0, y: 0, width: 1200, height: 630 },
    ])
    expect(fake.calls.texts).toEqual([])
    expect(fake.calls.encodes[0]?.mime).toBe("image/png")
    expect(result.primaryText).toContain("og-image-maker.png at 1200 × 630")
  })

  it("draws a background image with cover and the chosen overlay", async () => {
    const fake = installFakeCanvas()
    installFakeBitmap(800, 800)
    drawSocialImage(
      fake.context,
      values({ fit: "cover", overlay: 35, headline: "", subline: "" }),
      1200,
      630,
      {
        source: {} as CanvasImageSource,
        width: 800,
        height: 800,
        close: () => undefined,
      },
    )

    expect(fake.calls.draws[0]?.slice(1)).toEqual([0, -285, 1200, 1200])
    expect(fake.calls.fills.at(-1)?.fillStyle).toBe("rgba(12, 16, 24, 0.35)")
  })
})
