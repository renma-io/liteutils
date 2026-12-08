import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { encodeGif, GifFrameError, type GifFrame } from "./gif.ts"
import { context, textFile } from "../_shared/mediaFixtures.ts"

type GifValues = ValuesOf<typeof meta.fields>

const valuesFor = (presetIndex: number): GifValues => {
  const preset = meta.presets[presetIndex]
  if (preset === undefined) throw new Error("missing preset")
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  const extras = preset as {
    readonly defaults?: Partial<GifValues>
    readonly locked?: Partial<GifValues>
  }
  Object.assign(raw, extras.defaults, extras.locked)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const solidFrame = (red: number, green: number, blue: number): GifFrame => {
  const data = new Uint8ClampedArray(4 * 4 * 4)
  for (let index = 0; index < 16; index += 1) {
    data[index * 4] = red
    data[index * 4 + 1] = green
    data[index * 4 + 2] = blue
    data[index * 4 + 3] = 255
  }
  return { data, width: 4, height: 4 }
}

const ascii = (bytes: Uint8Array, start: number, length: number): string =>
  String.fromCharCode(...bytes.subarray(start, start + length))

const littleEndian = (bytes: Uint8Array, offset: number): number =>
  (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8)

describe("gif-maker", () => {
  it("covers both inventory rows with exact names and categories", () => {
    expect(meta.id).toBe("gif-maker")
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.primaryAction).toBe("Make GIF")
    expect(meta.accepts).toMatchObject({ multiple: true, min: 1, max: 200 })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["gif-maker", "GIF Maker", "images"],
      ["gif-maker-media", "Images to GIF", "media"],
    ])
    expect(meta.presets[0]?.alsoIn).toEqual(["media"])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })

  it("encodes every preset's defaults into a real GIF header", async () => {
    for (const [index] of meta.presets.entries()) {
      const values = valuesFor(index)
      const bytes = await encodeGif([solidFrame(220, 60, 40), solidFrame(40, 90, 220)], {
        delayMs: values.frameDuration * 1000,
        loop: values.loop,
        maxColors: Number(values.maxColors),
      })
      expect(ascii(bytes, 0, 6)).toBe("GIF89a")
      expect(littleEndian(bytes, 6)).toBe(4)
      expect(littleEndian(bytes, 8)).toBe(4)
      expect(ascii(bytes, 0, bytes.length)).toContain("NETSCAPE2.0")
    }
  })

  it("writes a two-frame GIF with the expected delay and loop flag", async () => {
    const bytes = await encodeGif([solidFrame(255, 0, 0), solidFrame(0, 0, 255)], {
      delayMs: 500,
      loop: true,
      maxColors: 16,
    })
    expect(ascii(bytes, 0, 6)).toBe("GIF89a")
    // Graphic control extension: 21 F9 04 <flags> <delay lo> <delay hi> ...
    const control = bytes.findIndex(
      (byte, index) => byte === 0x21 && bytes[index + 1] === 0xf9 && bytes[index + 2] === 0x04,
    )
    expect(control).toBeGreaterThan(0)
    expect(littleEndian(bytes, control + 4)).toBe(50)
    expect(ascii(bytes, bytes.length - 1, 1)).toBe(";")
  })

  it("rejects an empty frame list and mismatched dimensions", async () => {
    await expect(encodeGif([], { delayMs: 500, loop: true, maxColors: 16 })).rejects.toBeInstanceOf(
      GifFrameError,
    )
    await expect(
      encodeGif([solidFrame(0, 0, 0), { ...solidFrame(0, 0, 0), width: 3 }], {
        delayMs: 500,
        loop: true,
        maxColors: 16,
      }),
    ).rejects.toBeInstanceOf(GifFrameError)
  })

  it("returns notices for no files and a non-image", async () => {
    await expect(
      definition.run({ files: [], values: valuesFor(0), presetSlug: "gif-maker" }, context()),
    ).resolves.toMatchObject({ blocks: [{ kind: "notice" }] })
    await expect(
      definition.run(
        { files: [textFile()], values: valuesFor(0), presetSlug: "gif-maker" },
        context(),
      ),
    ).resolves.toMatchObject({ blocks: [{ kind: "notice" }] })
  })

  it("maps the legacy options with safe fallbacks", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("gif-maker has no legacyOptions")
    expect(legacy({}, "gif-maker")).toEqual({
      width: 640,
      height: 480,
      fit: "contain",
      background: "#ffffff",
      frameDuration: 0.5,
      maxColors: "256",
      loop: true,
      outputName: "animation.gif",
    })
    expect(
      legacy(
        {
          width: "320",
          height: "240",
          fit: "cover",
          background: "#000000",
          delay: "1.5",
          colors: "64",
          loop: "false",
          outputName: "clip",
        },
        "gif-maker",
      ),
    ).toMatchObject({
      width: 320,
      height: 240,
      fit: "cover",
      frameDuration: 1.5,
      maxColors: "64",
      loop: false,
      outputName: "clip",
    })
  })
})
