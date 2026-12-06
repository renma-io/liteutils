import { describe, expect, it } from "vitest"
import {
  evenDimension,
  frameFileName,
  guardVideoSize,
  loadGifenc,
  qualityProfile,
  videoBitrate,
} from "./video.ts"
import { MediaInputError } from "./media.ts"

describe("shared video helpers", () => {
  it("keeps output dimensions even and inside the 4K guard", () => {
    expect(evenDimension(319)).toBe(318)
    expect(evenDimension(320)).toBe(320)
    expect(evenDimension(1)).toBe(2)
    expect(() => guardVideoSize(1, 180)).toThrow(/at least 2/iu)
    expect(() => guardVideoSize(4_000, 2_074)).toThrow(/comfortable around 4K/iu)
    expect(() => guardVideoSize(3_840, 2_160)).not.toThrow()
  })

  it("maps the legacy quality profiles and bitrate clamps", () => {
    expect(qualityProfile("high")).toEqual({ pixelFactor: 0.22, audioBits: 192_000 })
    expect(qualityProfile("low")).toEqual({ pixelFactor: 0.06, audioBits: 96_000 })
    expect(qualityProfile("unknown")).toEqual({ pixelFactor: 0.12, audioBits: 128_000 })
    expect(videoBitrate(1_280, 720, 30, "medium")).toBe(3_317_760)
    expect(videoBitrate(16, 16, 1, "low")).toBe(350_000)
    expect(videoBitrate(3_840, 2_160, 60, "high")).toBe(16_000_000)
  })

  it("names extracted frames in the frozen three-digit form", () => {
    expect(frameFileName(0)).toBe("frame-001.png")
    expect(frameFileName(11)).toBe("frame-012.png")
    expect(frameFileName(999)).toBe("frame-1000.png")
  })

  it("loads gifenc and writes a three-colour GIF", async () => {
    const gifenc = await loadGifenc()
    const rgba = Uint8Array.from([
      255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255,
    ])
    const palette = gifenc.quantize(rgba, 4, { format: "rgb565" })
    expect(palette.length).toBeGreaterThanOrEqual(3)
    const indexed = gifenc.applyPalette(rgba, palette, "rgb565")
    expect(indexed).toHaveLength(4)
    const encoder = gifenc.GIFEncoder({ initialCapacity: 64, auto: true })
    encoder.writeFrame(indexed, 2, 2, { palette, delay: 100, repeat: 0 })
    encoder.finish()
    const bytes = encoder.bytes()
    expect(String.fromCharCode(...bytes.subarray(0, 6))).toBe("GIF89a")
    expect(bytes.length).toBeGreaterThan(20)
  })

  it("turns a missing encoder into expected media input", async () => {
    const video = await import("./video.ts")
    expect(() => video.chooseVideoMime("webm")).toThrow(MediaInputError)
    expect(() => video.chooseVideoMime("webm")).toThrow(/no MediaRecorder/iu)
  })
})
