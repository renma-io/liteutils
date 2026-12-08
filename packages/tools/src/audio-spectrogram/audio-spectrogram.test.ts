import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { colorFor, fftMagnitudes, spectrogramPixels } from "./spectrum.ts"
import { context, textFile } from "../_shared/mediaFixtures.ts"

type SpectrogramValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<SpectrogramValues> = {}): SpectrogramValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const sine = (size: number, bin: number): Float32Array => {
  const samples = new Float32Array(size)
  for (let index = 0; index < size; index += 1) {
    samples[index] = Math.sin((2 * Math.PI * bin * index) / size)
  }
  return samples
}

describe("audio-spectrogram", () => {
  it("declares the image job and its preset", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({ tokens: ["audio"], multiple: false, min: 1, max: 1 })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.fields.fftSize).toMatchObject({ type: "choice", default: "2048" })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["audio-spectrogram", "Audio Spectrogram", "media"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({
      width: 1200,
      height: 500,
      fftSize: "2048",
      maxFrequency: 8000,
      gain: 0,
      scheme: "magma",
      outputName: "spectrogram.png",
    })
  })

  it("finds the expected bin in a pure sine", () => {
    const magnitudes = fftMagnitudes(sine(1024, 10))
    let peak = 0
    for (let index = 0; index < magnitudes.length; index += 1) {
      if ((magnitudes[index] ?? 0) > (magnitudes[peak] ?? 0)) peak = index
    }
    expect(peak).toBe(10)
    expect(magnitudes[10]).toBeCloseTo(0.5, 2)
  })

  it("maps levels to RGB and writes an opaque image", () => {
    expect(colorFor(0, "mono")).toEqual([0, 0, 0])
    expect(colorFor(1, "mono")).toEqual([255, 255, 255])
    expect(colorFor(1, "magma")[0]).toBeGreaterThan(200)

    const spectrogram = spectrogramPixels(sine(512, 8), {
      width: 8,
      height: 8,
      fftSize: 64,
      sampleRate: 8000,
      maxFrequency: 4000,
      gainDb: 0,
      scheme: "magma",
    })
    expect(spectrogram.pixels).toHaveLength(8 * 8 * 4)
    expect(spectrogram.fftSize).toBe(64)
    expect(spectrogram.pixels.some((value, index) => index % 4 === 3 && value === 255)).toBe(true)
    expect(spectrogram.pixels.some((value, index) => index % 4 !== 3 && value > 0)).toBe(true)
  })

  it("returns a notice instead of throwing for missing or non-audio input", async () => {
    const empty = await definition.run(
      { files: [], values: values(), presetSlug: "audio-spectrogram" },
      context(),
    )
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })

    const wrong = await definition.run(
      {
        files: [textFile("notes.txt", "not audio")],
        values: values(),
        presetSlug: "audio-spectrogram",
      },
      context(),
    )
    expect(wrong.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })
})
