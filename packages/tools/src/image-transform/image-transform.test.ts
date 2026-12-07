import { afterEach, describe, expect, it, vi } from "vitest"
import { unzipSync } from "fflate"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import {
  cropPlan,
  drawTransform,
  flipFlags,
  frameSize,
  frameWidth,
  normalizedAngle,
  operationLabel,
  parseCropRatio,
  planTransform,
  rotatedSize,
  roundedRadius,
  transformEntryName,
  transformSuffix,
  type CropShape,
  type FlipDirection,
  type TransformOperation,
  type TransformValues,
} from "./transform.ts"

type PresetValues = ValuesOf<typeof meta.fields>
type Preset = (typeof meta.presets)[number]

interface PresetExtras {
  readonly defaults?: Partial<TransformValues>
  readonly locked?: Partial<TransformValues>
}

interface InventoryRow {
  readonly slug: string
  readonly name: string
  readonly operation: TransformOperation
  readonly locked: Partial<TransformValues> | undefined
  readonly defaults: Partial<TransformValues> | undefined
}

const INVENTORY: ReadonlyArray<InventoryRow> = [
  {
    slug: "batch-crop",
    name: "Batch Crop to Ratio",
    operation: "crop",
    locked: { operation: "crop" },
    defaults: undefined,
  },
  {
    slug: "batch-rotate",
    name: "Batch Rotate",
    operation: "rotate",
    locked: { operation: "rotate" },
    defaults: undefined,
  },
  {
    slug: "circle-crop",
    name: "Circle Crop",
    operation: "crop",
    locked: { operation: "crop", cropShape: "circle" },
    defaults: undefined,
  },
  {
    slug: "image-border",
    name: "Add Border & Frame",
    operation: "frame",
    locked: { operation: "frame" },
    defaults: undefined,
  },
  {
    slug: "image-flip",
    name: "Image Flipper",
    operation: "rotate",
    locked: { operation: "rotate", flip: "h" },
    defaults: { angle: 0 },
  },
  {
    slug: "image-transform",
    name: "Rotate, Flip & Crop (Batch)",
    operation: "rotate",
    locked: undefined,
    defaults: { operation: "rotate" },
  },
  {
    slug: "rounded-corners",
    name: "Rounded Corners",
    operation: "round",
    locked: { operation: "round" },
    defaults: undefined,
  },
]

/** The const-heavy preset tuple narrows away optional keys; read them by name. */
const extrasOf = (preset: Preset): PresetExtras => {
  const extras: {
    defaults?: Partial<TransformValues>
    locked?: Partial<TransformValues>
  } = {}
  if ("defaults" in preset) extras.defaults = preset.defaults
  if ("locked" in preset) extras.locked = preset.locked
  return extras
}

const presetOf = (slug: string): Preset => {
  const preset = meta.presets.find((candidate) => candidate.slug === slug)
  if (preset === undefined) throw new Error(`Missing preset ${slug}`)
  return preset
}

const presetValues = (slug: string, overrides: Partial<PresetValues> = {}): PresetValues => {
  const preset = presetOf(slug)
  const extras = extrasOf(preset)
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  Object.assign(raw, extras.defaults, overrides, extras.locked)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const values = (overrides: Partial<PresetValues> = {}): PresetValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const context = () => ({
  signal: new AbortController().signal,
  progress: () => undefined,
})

const png = (name = "sample.png", bytes: ReadonlyArray<number> = [1, 2, 3]): File =>
  new File([Uint8Array.from(bytes)], name, { type: "image/png" })

interface DrawingCalls {
  readonly fills: Array<{
    readonly fillStyle: string
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
  }>
  readonly draws: Array<ReadonlyArray<unknown>>
  readonly arcs: Array<{ readonly x: number; readonly y: number; readonly radius: number }>
  readonly arcTos: Array<ReadonlyArray<number>>
  readonly translates: Array<readonly [number, number]>
  readonly rotations: Array<number>
  readonly scales: Array<readonly [number, number]>
  saves: number
  restores: number
  clips: number
}

const drawingContext = (): {
  readonly calls: DrawingCalls
  readonly context: CanvasRenderingContext2D
} => {
  const calls: DrawingCalls = {
    fills: [],
    draws: [],
    arcs: [],
    arcTos: [],
    translates: [],
    rotations: [],
    scales: [],
    saves: 0,
    restores: 0,
    clips: 0,
  }
  const rendering = {
    fillStyle: "",
    imageSmoothingEnabled: false,
    imageSmoothingQuality: "low",
    save() {
      calls.saves += 1
    },
    restore() {
      calls.restores += 1
    },
    beginPath() {},
    closePath() {},
    rect() {},
    moveTo() {},
    arcTo(x1: number, y1: number, x2: number, y2: number, radius: number) {
      calls.arcTos.push([x1, y1, x2, y2, radius])
    },
    arc(x: number, y: number, radius: number) {
      calls.arcs.push({ x, y, radius })
    },
    clip() {
      calls.clips += 1
    },
    fillRect(x: number, y: number, width: number, height: number) {
      calls.fills.push({ fillStyle: rendering.fillStyle, x, y, width, height })
    },
    drawImage(...args: ReadonlyArray<unknown>) {
      calls.draws.push(args)
    },
    translate(x: number, y: number) {
      calls.translates.push([x, y])
    },
    rotate(angle: number) {
      calls.rotations.push(angle)
    },
    scale(x: number, y: number) {
      calls.scales.push([x, y])
    },
  }
  return { calls, context: rendering as unknown as CanvasRenderingContext2D }
}

interface FakeCanvas {
  width: number
  height: number
  getContext: () => CanvasRenderingContext2D
  toBlob: (callback: (blob: Blob | null) => void, mime?: string, quality?: number) => void
}

interface RunCalls {
  readonly encodes: Array<{
    readonly mime: string | undefined
    readonly quality: number | undefined
  }>
  readonly draws: Array<ReadonlyArray<unknown>>
  readonly fills: Array<{
    readonly fillStyle: string
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
  }>
  readonly arcs: Array<{ readonly x: number; readonly y: number; readonly radius: number }>
}

const installFakeCanvas = (): { readonly calls: RunCalls; readonly canvas: FakeCanvas } => {
  const calls: RunCalls = { encodes: [], draws: [], fills: [], arcs: [] }
  let fillStyle = ""
  const rendering = {
    get fillStyle() {
      return fillStyle
    },
    set fillStyle(value: string) {
      fillStyle = value
    },
    imageSmoothingEnabled: false,
    imageSmoothingQuality: "low",
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    rect() {},
    moveTo() {},
    arcTo() {},
    arc(x: number, y: number, radius: number) {
      calls.arcs.push({ x, y, radius })
    },
    clip() {},
    fillRect(x: number, y: number, width: number, height: number) {
      calls.fills.push({ fillStyle, x, y, width, height })
    },
    drawImage(...args: ReadonlyArray<unknown>) {
      calls.draws.push(args)
    },
    translate() {},
    rotate() {},
    scale() {},
  }
  const canvas: FakeCanvas = {
    width: 0,
    height: 0,
    getContext: () => rendering as unknown as CanvasRenderingContext2D,
    toBlob: (callback, mime, quality) => {
      calls.encodes.push({ mime, quality })
      callback(new Blob([new Uint8Array([1, 2, 3])], { type: mime ?? "application/octet-stream" }))
    },
  }
  vi.stubGlobal("document", { createElement: () => canvas })
  return { calls, canvas }
}

const installFakeBitmap = (width = 640, height = 420) => {
  const close = vi.fn()
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ width, height, close })),
  )
  return close
}

const run = async (
  files: ReadonlyArray<File>,
  slug: string,
  overrides: Partial<PresetValues> = {},
) => {
  const preset = presetOf(slug)
  const decoded = presetValues(slug, overrides)
  return definition.run({ files, values: decoded, presetSlug: preset.slug }, context())
}

const firstFileBlock = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return block
}

describe("image-transform metadata", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("declares one main-thread multi-image job with PNG and ZIP outputs", () => {
    expect(meta.id).toBe("image-transform")
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
      multiple: true,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image", "zip"], arity: "one" })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Transform")
    expect(meta.fields.operation.default).toBe("rotate")
    expect(definition.inspect).toBeTypeOf("function")
  })

  it("ships exactly the seven inventory presets in order with Images metadata", () => {
    expect(meta.presets).toHaveLength(7)
    expect(meta.presets.map((preset) => [preset.slug, preset.name])).toEqual(
      INVENTORY.map((row) => [row.slug, row.name]),
    )
    for (const row of INVENTORY) {
      const preset = presetOf(row.slug)
      expect(preset.category).toBe("images")
      expect(preset.alsoIn).toEqual([])
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.copy.howTo?.length ?? 0).toBeLessThanOrEqual(5)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.faq.every((item) => item.q.length > 0 && item.a.length > 0)).toBe(true)
      expect(preset.copy.example?.length ?? 0).toBeGreaterThan(0)
    }
    expect(new Set(meta.presets.map((preset) => preset.name)).size).toBe(7)
  })

  it("locks each narrow preset intent and leaves the general selector editable", () => {
    for (const row of INVENTORY) {
      const preset = presetOf(row.slug)
      const extras = extrasOf(preset)
      expect(extras.locked, row.slug).toEqual(row.locked)
      expect(extras.defaults, row.slug).toEqual(row.defaults)
      if (row.locked !== undefined) {
        expect(presetValues(row.slug), row.slug).toMatchObject(row.locked)
      }
    }
    expect(extrasOf(presetOf("image-transform")).locked).toBeUndefined()
    expect(meta.fields.operation.visibleWhen).toBeUndefined()
  })

  it("decodes the exact starting values for every preset", () => {
    expect(presetValues("batch-crop")).toMatchObject({
      operation: "crop",
      ratio: "1:1",
      cropShape: "rectangle",
      cropX: 50,
      cropY: 50,
    })
    expect(presetValues("batch-rotate")).toMatchObject({
      operation: "rotate",
      angle: 90,
      flip: "none",
    })
    expect(presetValues("circle-crop")).toMatchObject({
      operation: "crop",
      cropShape: "circle",
    })
    expect(presetValues("image-border")).toMatchObject({
      operation: "frame",
      borderWidth: 24,
      borderColor: "#F4F0E8",
    })
    expect(presetValues("image-flip")).toMatchObject({
      operation: "rotate",
      angle: 0,
      flip: "h",
    })
    expect(presetValues("image-transform")).toMatchObject({
      operation: "rotate",
      angle: 90,
      flip: "none",
      ratio: "1:1",
    })
    expect(presetValues("rounded-corners")).toMatchObject({
      operation: "round",
      radius: 32,
    })
  })

  it("lets every lock beat a conflicting raw value", () => {
    expect(presetValues("batch-crop", { operation: "round" }).operation).toBe("crop")
    expect(presetValues("batch-rotate", { operation: "frame" }).operation).toBe("rotate")
    expect(
      presetValues("circle-crop", { operation: "rotate", cropShape: "rectangle" }),
    ).toMatchObject({ operation: "crop", cropShape: "circle" })
    expect(presetValues("image-border", { operation: "crop" }).operation).toBe("frame")
    expect(presetValues("image-flip", { operation: "crop", flip: "v" })).toMatchObject({
      operation: "rotate",
      flip: "h",
    })
    expect(presetValues("rounded-corners", { operation: "crop" }).operation).toBe("round")
    expect(presetValues("image-transform", { operation: "frame" }).operation).toBe("frame")
  })

  it("shows each operation's controls only while that operation is selected", () => {
    expect(meta.fields.ratio).toMatchObject({
      visibleWhen: { field: "operation", is: ["crop"] },
    })
    expect(meta.fields.cropShape).toMatchObject({
      visibleWhen: { field: "operation", is: ["crop"] },
    })
    expect(meta.fields.cropX).toMatchObject({
      visibleWhen: { field: "operation", is: ["crop"] },
    })
    expect(meta.fields.cropY).toMatchObject({
      visibleWhen: { field: "operation", is: ["crop"] },
    })
    expect(meta.fields.angle).toMatchObject({
      visibleWhen: { field: "operation", is: ["rotate"] },
    })
    expect(meta.fields.flip).toMatchObject({
      visibleWhen: { field: "operation", is: ["rotate"] },
    })
    expect(meta.fields.borderWidth).toMatchObject({
      visibleWhen: { field: "operation", is: ["frame"] },
    })
    expect(meta.fields.borderColor).toMatchObject({
      visibleWhen: { field: "operation", is: ["frame"] },
    })
    expect(meta.fields.radius).toMatchObject({
      visibleWhen: { field: "operation", is: ["round"] },
    })
  })
})

describe("image-transform geometry", () => {
  it("parses exact colon ratios and rejects anything else", () => {
    expect(parseCropRatio("1:1")).toEqual({ width: 1, height: 1 })
    expect(parseCropRatio(" 16 : 9 ")).toEqual({ width: 16, height: 9 })
    expect(parseCropRatio("3:2")).toEqual({ width: 3, height: 2 })
    expect(() => parseCropRatio("16")).toThrow(/ratio like 1:1/iu)
    expect(() => parseCropRatio("1:1:1")).toThrow(/ratio like 1:1/iu)
    expect(() => parseCropRatio("0:1")).toThrow(/positive numbers/iu)
    expect(() => parseCropRatio("-4:3")).toThrow(/positive numbers/iu)
    expect(() => parseCropRatio("wide:9")).toThrow(/positive numbers/iu)
  })

  it("fits the largest centred crop window for landscape and portrait sources", () => {
    expect(cropPlan(640, 420, "1:1", "rectangle")).toEqual({
      x: 110,
      y: 0,
      width: 420,
      height: 420,
    })
    expect(cropPlan(640, 420, "16:9", "rectangle")).toEqual({
      x: 0,
      y: 30,
      width: 640,
      height: 360,
    })
    expect(cropPlan(420, 640, "1:1", "rectangle")).toEqual({
      x: 0,
      y: 110,
      width: 420,
      height: 420,
    })
    expect(cropPlan(420, 640, "9:16", "rectangle")).toEqual({
      x: 30,
      y: 0,
      width: 360,
      height: 640,
    })
  })

  it("moves the crop window with the two percentage offsets", () => {
    expect(cropPlan(640, 420, "1:1", "rectangle", 0, 50)).toMatchObject({ x: 0, y: 0 })
    expect(cropPlan(640, 420, "1:1", "rectangle", 100, 50)).toMatchObject({ x: 220, y: 0 })
    expect(cropPlan(420, 640, "1:1", "rectangle", 50, 0)).toMatchObject({ x: 0, y: 0 })
    expect(cropPlan(420, 640, "1:1", "rectangle", 50, 100)).toMatchObject({ x: 0, y: 220 })
  })

  it("forces a square window for a circle crop and floors every side at one pixel", () => {
    expect(cropPlan(640, 420, "16:9", "circle", 0, 100)).toEqual({
      x: 0,
      y: 0,
      width: 420,
      height: 420,
    })
    expect(cropPlan(420, 640, "1:1", "circle")).toEqual({
      x: 0,
      y: 110,
      width: 420,
      height: 420,
    })
    expect(cropPlan(1, 1, "1:1", "rectangle")).toEqual({ x: 0, y: 0, width: 1, height: 1 })
    expect(cropPlan(1, 1, "100:1", "rectangle")).toEqual({ x: 0, y: 0, width: 1, height: 1 })
    expect(cropPlan(640, 420, "4:1", "rectangle")).toEqual({
      x: 0,
      y: 130,
      width: 640,
      height: 160,
    })
  })

  it("computes the exact rotated bounding box", () => {
    expect(rotatedSize(640, 420, 0)).toEqual({ width: 640, height: 420 })
    expect(rotatedSize(640, 420, 90)).toEqual({ width: 420, height: 640 })
    expect(rotatedSize(640, 420, 180)).toEqual({ width: 640, height: 420 })
    expect(rotatedSize(640, 420, 270)).toEqual({ width: 420, height: 640 })
    expect(rotatedSize(640, 420, -90)).toEqual({ width: 420, height: 640 })
    expect(rotatedSize(640, 420, 45)).toEqual({ width: 750, height: 750 })
    expect(rotatedSize(640, 420, 360)).toEqual({ width: 640, height: 420 })
    expect(rotatedSize(1, 1, 45)).toEqual({ width: 1, height: 1 })
    expect(normalizedAngle(-90)).toBe(270)
    expect(normalizedAngle(450)).toBe(90)
    expect(normalizedAngle(359.6)).toBe(0)
  })

  it("adds the frame outside the image and clamps its width", () => {
    expect(frameWidth(24)).toBe(24)
    expect(frameWidth(-4)).toBe(0)
    expect(frameWidth(999)).toBe(200)
    expect(frameWidth(Number.NaN)).toBe(0)
    expect(frameSize(640, 420, 24)).toEqual({ width: 688, height: 468 })
    expect(frameSize(640, 420, 0)).toEqual({ width: 640, height: 420 })
    expect(frameSize(1, 1, 24)).toEqual({ width: 49, height: 49 })
  })

  it("clamps a rounded radius to half the shorter side", () => {
    expect(roundedRadius(32, 640, 420)).toBe(32)
    expect(roundedRadius(500, 640, 420)).toBe(210)
    expect(roundedRadius(-2, 640, 420)).toBe(0)
    expect(roundedRadius(32, 1, 1)).toBe(0.5)
    expect(roundedRadius(32, 10, 4)).toBe(2)
  })

  it("reports flip flags for every direction", () => {
    expect(flipFlags("none")).toEqual({ horizontal: false, vertical: false })
    expect(flipFlags("h")).toEqual({ horizontal: true, vertical: false })
    expect(flipFlags("v")).toEqual({ horizontal: false, vertical: true })
    expect(flipFlags("both")).toEqual({ horizontal: true, vertical: true })
  })

  it("names exact operation suffixes and preserves safe stems", () => {
    expect(transformSuffix(values({ operation: "crop", ratio: "1:1" }))).toBe("-crop-1x1")
    expect(transformSuffix(values({ operation: "crop", ratio: "16:9" }))).toBe("-crop-16x9")
    expect(transformSuffix(values({ operation: "crop", cropShape: "circle" }))).toBe("-circle")
    expect(transformSuffix(values({ operation: "rotate", angle: 90, flip: "none" }))).toBe("-rot90")
    expect(transformSuffix(values({ operation: "rotate", angle: 0, flip: "h" }))).toBe("-flipx")
    expect(transformSuffix(values({ operation: "rotate", angle: 0, flip: "v" }))).toBe("-flipy")
    expect(transformSuffix(values({ operation: "rotate", angle: 180, flip: "both" }))).toBe(
      "-rot180-flipx-flipy",
    )
    expect(transformSuffix(values({ operation: "frame", borderWidth: 24 }))).toBe("-frame-24")
    expect(transformSuffix(values({ operation: "round", radius: 32 }))).toBe("-round-32")
    expect(transformEntryName("sample.png", "-crop-1x1")).toBe("sample-crop-1x1.png")
    expect(transformEntryName("archive.tar.jpg", "-rot90")).toBe("archive.tar-rot90.png")
    expect(transformEntryName("folder/photo.PNG", "-circle")).toBe("folder-photo-circle.png")
    expect(transformEntryName(".png", "-round-32")).toBe("image-round-32.png")
    expect(operationLabel("crop")).toBe("Crop")
    expect(operationLabel("rotate")).toBe("Rotate")
    expect(operationLabel("frame")).toBe("Frame")
    expect(operationLabel("round")).toBe("Rounded corners")
  })
})

describe("image-transform drawing", () => {
  it("draws a rectangle crop from the source window onto an empty canvas", () => {
    const fake = drawingContext()
    const plan = planTransform(640, 420, values({ operation: "crop" }))
    drawTransform(fake.context, {} as CanvasImageSource, plan, 640, 420)
    expect(plan).toMatchObject({ width: 420, height: 420, cropShape: "rectangle" })
    expect(fake.calls.fills).toEqual([])
    expect(fake.calls.clips).toBe(0)
    expect(fake.calls.draws[0]?.slice(1)).toEqual([110, 0, 420, 420, 0, 0, 420, 420])
  })

  it("clips a circle crop to the centre with a transparent outside", () => {
    const fake = drawingContext()
    const plan = planTransform(
      640,
      420,
      values({ operation: "crop", cropShape: "circle" as CropShape }),
    )
    drawTransform(fake.context, {} as CanvasImageSource, plan, 640, 420)
    expect(fake.calls.fills).toEqual([])
    expect(fake.calls.arcs).toEqual([{ x: 210, y: 210, radius: 210 }])
    expect(fake.calls.clips).toBe(1)
    expect(fake.calls.saves).toBe(1)
    expect(fake.calls.restores).toBe(1)
  })

  it("rotates around the canvas centre and applies both flips", () => {
    const fake = drawingContext()
    const plan = planTransform(
      640,
      420,
      values({ operation: "rotate", angle: 90, flip: "both" as FlipDirection }),
    )
    drawTransform(fake.context, {} as CanvasImageSource, plan, 640, 420)
    expect(fake.calls.fills).toEqual([])
    expect(fake.calls.translates).toEqual([[210, 320]])
    expect(fake.calls.rotations[0]).toBeCloseTo(Math.PI / 2, 10)
    expect(fake.calls.scales).toEqual([[-1, -1]])
    expect(fake.calls.draws[0]?.slice(1)).toEqual([-320, -210, 640, 420])
  })

  it("paints only the frame border and keeps the source pixels inside", () => {
    const fake = drawingContext()
    const plan = planTransform(
      640,
      420,
      values({ operation: "frame", borderWidth: 24, borderColor: "#abc" }),
    )
    drawTransform(fake.context, {} as CanvasImageSource, plan, 640, 420)
    expect(plan).toMatchObject({ width: 688, height: 468, borderColor: "#AABBCC" })
    expect(fake.calls.fills).toEqual([
      { fillStyle: "#AABBCC", x: 0, y: 0, width: 688, height: 468 },
    ])
    expect(fake.calls.draws[0]?.slice(1)).toEqual([24, 24, 640, 420])

    const zero = drawingContext()
    const noBorder = planTransform(640, 420, values({ operation: "frame", borderWidth: 0 }))
    drawTransform(zero.context, {} as CanvasImageSource, noBorder, 640, 420)
    expect(zero.calls.fills).toEqual([])
    expect(zero.calls.draws[0]?.slice(1)).toEqual([0, 0, 640, 420])
  })

  it("clips rounded corners and leaves the outside transparent", () => {
    const fake = drawingContext()
    const plan = planTransform(640, 420, values({ operation: "round", radius: 32 }))
    drawTransform(fake.context, {} as CanvasImageSource, plan, 640, 420)
    expect(plan.radius).toBe(32)
    expect(fake.calls.fills).toEqual([])
    expect(fake.calls.arcTos).toHaveLength(4)
    expect(fake.calls.clips).toBe(1)
    expect(fake.calls.draws[0]?.slice(1)).toEqual([0, 0, 640, 420])

    const square = drawingContext()
    const noRadius = planTransform(640, 420, values({ operation: "round", radius: 0 }))
    drawTransform(square.context, {} as CanvasImageSource, noRadius, 640, 420)
    expect(noRadius.radius).toBe(0)
    expect(square.calls.arcTos).toEqual([])
    expect(square.calls.clips).toBe(0)
  })
})

describe("image-transform runs", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("crops one image to a PNG and names it after the source stem", async () => {
    const fake = installFakeCanvas()
    const close = installFakeBitmap(640, 420)
    const result = await run([png()], "batch-crop")
    const block = firstFileBlock(result)
    expect(block.name).toBe("sample-crop-1x1.png")
    expect(block.mime).toBe("image/png")
    expect(fake.calls.encodes).toEqual([{ mime: "image/png", quality: undefined }])
    expect(close).toHaveBeenCalledTimes(1)
    expect(result.primaryText).toBe(
      "Cropped sample.png from 640×420 to 420×420 and saved sample-crop-1x1.png.",
    )
    expect(fake.calls.fills).toEqual([])
  })

  it("circle-crops one image to a transparent square PNG", async () => {
    const fake = installFakeCanvas()
    installFakeBitmap(640, 420)
    const result = await run([png()], "circle-crop")
    const block = firstFileBlock(result)
    expect(block.name).toBe("sample-circle.png")
    expect(fake.calls.arcs).toEqual([{ x: 210, y: 210, radius: 210 }])
    expect(result.primaryText).toBe(
      "Circle-cropped sample.png to 420×420 and saved sample-circle.png.",
    )
    expect(fake.calls.fills).toEqual([])
  })

  it("flips one image without an opaque background", async () => {
    const fake = installFakeCanvas()
    installFakeBitmap(640, 420)
    const result = await run([png()], "image-flip")
    const block = firstFileBlock(result)
    expect(block.name).toBe("sample-flipx.png")
    expect(result.primaryText).toBe("Flipped sample.png horizontally and saved sample-flipx.png.")
    expect(fake.calls.fills).toEqual([])
  })

  it("rotates one image exactly 90 degrees and reports the new size", async () => {
    installFakeCanvas()
    installFakeBitmap(640, 420)
    const result = await run([png()], "batch-rotate")
    const block = firstFileBlock(result)
    expect(block.name).toBe("sample-rot90.png")
    expect(result.primaryText).toBe(
      "Rotated sample.png 90° clockwise and saved sample-rot90.png. 640×420 → 420×640.",
    )
  })

  it("frames one image outside its edge and keeps the border exact", async () => {
    const fake = installFakeCanvas()
    installFakeBitmap(640, 420)
    const result = await run([png()], "image-border")
    const block = firstFileBlock(result)
    expect(block.name).toBe("sample-frame-24.png")
    expect(fake.calls.fills).toEqual([
      { fillStyle: "#F4F0E8", x: 0, y: 0, width: 688, height: 468 },
    ])
    expect(result.primaryText).toBe(
      "Framed sample.png at 688×468 with a 24px border and saved sample-frame-24.png.",
    )
  })

  it("rounds one image with the requested radius", async () => {
    installFakeCanvas()
    installFakeBitmap(640, 420)
    const result = await run([png()], "rounded-corners")
    expect(firstFileBlock(result).name).toBe("sample-round-32.png")
    expect(result.primaryText).toBe(
      "Rounded the corners of sample.png at 32px and saved sample-round-32.png. 640×420.",
    )
  })

  it("lets the general Image Transform preset choose a different operation", async () => {
    installFakeCanvas()
    installFakeBitmap(640, 420)
    const result = await run([png()], "image-transform", {
      operation: "crop",
      ratio: "16:9",
    })
    expect(firstFileBlock(result).name).toBe("sample-crop-16x9.png")
    expect(result.primaryText).toContain("from 640×420 to 640×360")
  })

  it("returns one ZIP for many outputs and numbers colliding stems", async () => {
    const fake = installFakeCanvas()
    const close = installFakeBitmap(640, 420)
    const result = await run([png(), png()], "batch-crop")
    const block = firstFileBlock(result)
    expect(block.name).toBe("batch-crop.zip")
    expect(block.mime).toBe("application/zip")
    expect(fake.calls.encodes).toHaveLength(2)
    expect(close).toHaveBeenCalledTimes(2)
    const archive = unzipSync(new Uint8Array(await block.data.arrayBuffer()))
    expect(Object.keys(archive).toSorted()).toEqual([
      "sample-crop-1x1-2.png",
      "sample-crop-1x1.png",
    ])
    expect(archive["sample-crop-1x1.png"]).toEqual(Uint8Array.of(1, 2, 3))
    expect(result.primaryText).toContain("2 of 2 images")
    expect(result.primaryText).toContain("ZIP: batch-crop.zip")
    expect(result.primaryText).toContain("sample.png → sample-crop-1x1-2.png")
  })

  it("preserves distinct stems in a ZIP and uses the preset as the archive name", async () => {
    installFakeCanvas()
    installFakeBitmap(640, 420)
    const result = await run([png("red.png"), png("blue.png")], "rounded-corners")
    const block = firstFileBlock(result)
    expect(block.name).toBe("rounded-corners.zip")
    const archive = unzipSync(new Uint8Array(await block.data.arrayBuffer()))
    expect(Object.keys(archive).toSorted()).toEqual(["blue-round-32.png", "red-round-32.png"])
  })

  it("skips an unreadable batch member and still writes the ZIP", async () => {
    installFakeCanvas()
    installFakeBitmap(640, 420)
    const bad = new File(["not an image"], "notes.txt", { type: "text/plain" })
    const result = await run([png("good.png"), bad], "batch-crop")
    const block = firstFileBlock(result)
    const archive = unzipSync(new Uint8Array(await block.data.arrayBuffer()))
    expect(Object.keys(archive)).toEqual(["good-crop-1x1.png"])
    expect(result.blocks.some((candidate) => candidate.kind === "notice")).toBe(true)
    expect(result.primaryText).toContain("notes.txt")
    expect(result.primaryText).toContain("1 of 2 images")
  })

  it("returns a notice when every batch member fails", async () => {
    installFakeCanvas()
    installFakeBitmap(640, 420)
    const result = await run(
      [
        new File(["a"], "one.txt", { type: "text/plain" }),
        new File(["b"], "two.txt", { type: "text/plain" }),
      ],
      "batch-rotate",
    )
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "No images could be transformed",
    })
    expect(result.primaryText).toContain("0 of 2 images transformed")
  })

  it("returns a notice for an empty drop", async () => {
    installFakeCanvas()
    const result = await run([], "batch-crop")
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not transform these images",
      body: "Choose at least one image to transform.",
    })
  })

  for (const row of INVENTORY) {
    it(`transforms a 1 × 1 image with the ${row.slug} preset`, async () => {
      const fake = installFakeCanvas()
      installFakeBitmap(1, 1)
      const result = await run([png("pixel.png")], row.slug)
      const block = firstFileBlock(result)
      expect(block.mime).toBe("image/png")
      expect(fake.calls.encodes).toHaveLength(1)
      if (row.slug === "image-border") {
        expect(fake.canvas.width).toBe(49)
        expect(fake.canvas.height).toBe(49)
      } else {
        expect(fake.canvas.width).toBe(1)
        expect(fake.canvas.height).toBe(1)
      }
    })
  }
})
