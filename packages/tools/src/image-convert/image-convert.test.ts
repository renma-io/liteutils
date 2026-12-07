import { afterEach, describe, expect, it, vi } from "vitest"
import { decodeValues, type Preset, type ValuesOf } from "@liteutils/toolkit"
import definition, { conversionName, conversionPlan, qualityFraction } from "./index.ts"
import { meta } from "./meta.ts"

type ConvertValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<ConvertValues> = {}): ConvertValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const presetOf = (slug: string): Preset<ConvertValues> => {
  const preset = meta.presets.find((candidate) => candidate.slug === slug)
  if (preset === undefined) throw new Error(`Missing preset ${slug}`)
  return preset
}

const presetValues = (slug: string, overrides: Partial<ConvertValues> = {}): ConvertValues => {
  const preset = presetOf(slug)
  const decoded = decodeValues(meta.fields, {
    ...preset.defaults,
    ...overrides,
    ...preset.locked,
  })
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const context = () => ({
  signal: new AbortController().signal,
  progress: () => undefined,
})

const INVENTORY_PRESETS = [
  { slug: "avif-to-jpg", name: "AVIF to JPG", format: "jpeg" },
  { slug: "avif-to-png", name: "AVIF to PNG", format: "png" },
  { slug: "bmp-to-png", name: "BMP to PNG", format: "png" },
  { slug: "gif-to-png", name: "GIF to PNG", format: "png" },
  { slug: "jpg-to-png", name: "JPG to PNG", format: "png" },
  { slug: "jpg-to-webp", name: "JPG to WebP", format: "webp" },
  { slug: "png-to-jpg", name: "PNG to JPG", format: "jpeg" },
  { slug: "png-to-webp", name: "PNG to WebP", format: "webp" },
  { slug: "webp-to-jpg", name: "WebP to JPG", format: "jpeg" },
  { slug: "webp-to-png", name: "WebP to PNG", format: "png" },
] as const

interface FakeCanvasCalls {
  readonly fills: Array<{
    readonly fillStyle: string
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
  }>
  readonly draws: Array<ReadonlyArray<unknown>>
  readonly encodes: Array<{
    readonly mime: string | undefined
    readonly quality: number | undefined
  }>
}

const installFakeCanvas = (): FakeCanvasCalls => {
  const calls: FakeCanvasCalls = { fills: [], draws: [], encodes: [] }
  const rendering = {
    fillStyle: "",
    imageSmoothingEnabled: false,
    imageSmoothingQuality: "low",
    fillRect: (x: number, y: number, width: number, height: number) => {
      calls.fills.push({ fillStyle: rendering.fillStyle, x, y, width, height })
    },
    drawImage: (...args: ReadonlyArray<unknown>) => {
      calls.draws.push(args)
    },
  }
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => rendering,
    toBlob: (callback: (blob: Blob | null) => void, mime?: string, quality?: number) => {
      calls.encodes.push({ mime, quality })
      callback(new Blob([new Uint8Array([1, 2, 3])], { type: mime ?? "application/octet-stream" }))
    },
  }
  vi.stubGlobal("document", { createElement: () => canvas })
  return calls
}

const installFakeBitmap = (width = 3, height = 2) => {
  const close = vi.fn()
  vi.stubGlobal("createImageBitmap", async () => ({ width, height, close }))
  return close
}

describe("image-convert", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("declares the legacy convert fields and one-file image port", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".bmp"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.fields.format).toMatchObject({ default: "webp" })
    expect(meta.fields.quality).toMatchObject({ default: 90, min: 1, max: 100, step: 1 })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Convert")
    expect(meta.presets[0]).toMatchObject({
      slug: "image-convert",
      name: "Image Converter",
      category: "images",
      featured: true,
    })
  })

  it("decodes the preset defaults and keeps the old slider range", () => {
    expect(values()).toEqual({ format: "webp", quality: 90 })
    expect(values({ format: "avif", quality: 55 })).toEqual({ format: "avif", quality: 55 })
  })

  it("computes the canvas quality fraction and output name", () => {
    expect(qualityFraction(90)).toBe(0.9)
    expect(qualityFraction(1)).toBe(0.01)
    expect(qualityFraction(200)).toBe(1)
    expect(qualityFraction(0)).toBe(0.01)
    expect(conversionName("photo.png", "webp")).toBe("photo.webp")
    expect(conversionName("archive.tar.png", "avif")).toBe("archive.tar.avif")
  })

  it("maps every legacy option, including the frozen invalid-format fallback", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("image-convert must map legacy options")
    expect(legacy({}, "image-convert")).toEqual({ format: "webp", quality: 90 })
    expect(legacy({ format: "jpg", quality: "35" }, "image-convert")).toEqual({
      format: "jpeg",
      quality: 35,
    })
    expect(legacy({ format: "bogus", quality: "0" }, "image-convert")).toEqual({
      format: "png",
      quality: 1,
    })
    expect(legacy({ quality: "1000" }, "image-convert")).toMatchObject({ quality: 100 })
    expect(legacy({ quality: "wide" }, "image-convert")).toMatchObject({ quality: 90 })
  })

  it("adds exactly the ten inventory presets with their names and format locks", () => {
    expect(meta.presets).toHaveLength(11)
    expect(meta.presets.slice(1).map((preset) => preset.slug)).toEqual(
      INVENTORY_PRESETS.map((preset) => preset.slug),
    )
    for (const expected of INVENTORY_PRESETS) {
      const preset = presetOf(expected.slug)
      expect(preset).toMatchObject({
        name: expected.name,
        category: "images",
        locked: { format: expected.format },
      })
      expect(preset.alsoIn).toBeUndefined()
      expect(preset.featured).toBeUndefined()
      expect(preset.defaults).toBeUndefined()
      expect(presetValues(expected.slug)).toEqual({
        format: expected.format,
        quality: 90,
      })
    }
  })

  it("lets every narrow preset lock win over conflicting raw values", () => {
    for (const expected of INVENTORY_PRESETS) {
      const conflict = expected.format === "jpeg" ? "png" : "avif"
      expect(presetValues(expected.slug, { format: conflict, quality: 55 })).toEqual({
        format: expected.format,
        quality: 55,
      })
    }
  })

  it("keeps original, complete copy on every inventory preset", () => {
    const names = new Set(meta.presets.map((preset) => preset.name))
    expect(names.size).toBe(meta.presets.length)
    for (const expected of INVENTORY_PRESETS) {
      const preset = presetOf(expected.slug)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.copy.howTo?.length ?? 0).toBeLessThanOrEqual(5)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(JSON.stringify(preset.copy)).toMatch(
        /one image per run|one GIF per run|single file per run|single image per run/i,
      )
    }
    expect(JSON.stringify(presetOf("gif-to-png").copy)).toMatch(/first GIF frame/i)
    expect(JSON.stringify(presetOf("png-to-jpg").copy)).toMatch(/white/i)
    expect(JSON.stringify(presetOf("avif-to-jpg").copy)).toMatch(/browser/i)
  })

  it("plans PNG, JPG and WebP output names, MIME types and backgrounds", () => {
    expect(conversionPlan("photo.png", "jpeg", 90)).toEqual({
      format: "jpeg",
      name: "photo.jpg",
      mime: "image/jpeg",
      quality: 0.9,
      background: "#FFFFFF",
    })
    expect(conversionPlan("photo.jpg", "png", 90)).toEqual({
      format: "png",
      name: "photo.png",
      mime: "image/png",
      quality: 0.9,
      background: undefined,
    })
    expect(conversionPlan("photo.avif", "webp", 55)).toEqual({
      format: "webp",
      name: "photo.webp",
      mime: "image/webp",
      quality: 0.55,
      background: undefined,
    })
    expect(conversionPlan("archive.tar.png", "jpeg", 200).quality).toBe(1)
  })

  it("converts a PNG to JPG on white and downloads the locked format", async () => {
    const calls = installFakeCanvas()
    const close = installFakeBitmap()
    const result = await definition.run(
      {
        files: [new File([new Uint8Array([1, 2, 3])], "photo.png", { type: "image/png" })],
        values: presetValues("png-to-jpg"),
        presetSlug: "png-to-jpg",
      },
      context(),
    )

    expect(calls.fills).toEqual([{ fillStyle: "#FFFFFF", x: 0, y: 0, width: 3, height: 2 }])
    expect(calls.draws).toHaveLength(1)
    expect(calls.encodes).toEqual([{ mime: "image/jpeg", quality: 0.9 }])
    expect(close).toHaveBeenCalledTimes(1)
    expect(result.blocks[0]).toMatchObject({
      kind: "file",
      name: "photo.jpg",
      mime: "image/jpeg",
    })
    expect(result.primaryText).toContain("to JPG")
  })

  it("converts a JPG to PNG without flattening transparency", async () => {
    const calls = installFakeCanvas()
    installFakeBitmap(4, 3)
    const result = await definition.run(
      {
        files: [new File([new Uint8Array([4, 5, 6])], "photo.jpg", { type: "image/jpeg" })],
        values: presetValues("jpg-to-png"),
        presetSlug: "jpg-to-png",
      },
      context(),
    )

    expect(calls.fills).toEqual([])
    expect(calls.encodes).toEqual([{ mime: "image/png", quality: undefined }])
    expect(result.blocks[0]).toMatchObject({
      kind: "file",
      name: "photo.png",
      mime: "image/png",
    })
    expect(result.primaryText).toContain("to PNG")
  })

  it("converts a PNG to WebP at the selected quality without a background", async () => {
    const calls = installFakeCanvas()
    installFakeBitmap(2, 2)
    const result = await definition.run(
      {
        files: [new File([new Uint8Array([7, 8, 9])], "photo.png", { type: "image/png" })],
        values: presetValues("png-to-webp", { quality: 55 }),
        presetSlug: "png-to-webp",
      },
      context(),
    )

    expect(calls.fills).toEqual([])
    expect(calls.encodes).toEqual([{ mime: "image/webp", quality: 0.55 }])
    expect(result.blocks[0]).toMatchObject({
      kind: "file",
      name: "photo.webp",
      mime: "image/webp",
    })
    expect(result.primaryText).toContain("to WEBP")
  })

  it("returns a user-facing notice when the browser cannot decode AVIF", async () => {
    installFakeCanvas()
    vi.stubGlobal("createImageBitmap", async () => {
      throw new Error("AVIF is not supported")
    })
    class FailingImage {
      decoding = ""
      naturalWidth = 0
      naturalHeight = 0
      width = 0
      height = 0
      onload: (() => void) | null = null
      onerror: (() => void) | null = null
      set src(_value: string) {
        queueMicrotask(() => this.onerror?.())
      }
    }
    vi.stubGlobal("Image", FailingImage)
    const result = await definition.run(
      {
        files: [new File([new Uint8Array([1])], "photo.avif", { type: "image/avif" })],
        values: presetValues("avif-to-jpg"),
        presetSlug: "avif-to-jpg",
      },
      context(),
    )

    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not convert this image",
    })
    if (result.blocks[0]?.kind !== "notice") throw new Error("expected a notice")
    expect(result.blocks[0].body).toContain("AVIF")
    expect(result.blocks[0].body).toContain("browser")
  })
})
