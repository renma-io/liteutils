import { describe, expect, it } from "vitest"
import { decodeValues } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { effectiveEnd, trimReceipt } from "./trim.ts"
import { context, textFile } from "../_shared/pdfFixtures.ts"

const values = (overrides: Record<string, unknown> = {}) => {
  const decoded = decodeValues(meta.fields, {
    start: 0.2,
    end: 1.6,
    quality: "medium",
    fps: 30,
    ...overrides,
  })
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("video-trim", () => {
  it("declares the frozen fields and a main-thread batch", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.icon).toBe("film")
    expect(meta.sample).toBe("video")
    expect(meta.accepts).toEqual({
      tokens: ["video"],
      mimes: ["video/*"],
      extensions: [".mp4", ".webm", ".mov"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["video"], arity: "one" })
    expect(meta.presets[0]).toMatchObject({
      slug: "video-trim",
      name: "Trim Video",
      description: "Cut a section out of a video.",
    })
    expect(meta.fields.start).toMatchObject({ default: 0, min: 0, step: 0.1 })
    expect(meta.fields.end).toMatchObject({ default: 0, min: 0, step: 0.1 })
    expect(meta.fields.quality).toMatchObject({ type: "choice", default: "medium" })
    expect(meta.fields.fps).toMatchObject({ default: 30, min: 1, max: 60 })
    expect(definition.batch).toMatchObject({ runsIn: "main" })
  })

  it("treats end 0 as the rest of the clip", () => {
    expect(effectiveEnd(12.5, 0)).toBe(12.5)
    expect(effectiveEnd(12.5, 4)).toBe(4)
    expect(effectiveEnd(12.5, 99)).toBe(12.5)
  })

  it("maps the legacy start, end, quality and frame rate", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("video-trim must map legacy options")
    expect(
      legacy({ start: "-2", end: "3.5", quality: "medium", fps: "24.4" }, "video-trim"),
    ).toEqual({
      start: 0,
      end: 3.5,
      quality: "medium",
      fps: 24,
    })
    expect(legacy({ start: "0", end: "0", quality: "best", fps: "99" }, "video-trim")).toEqual({
      start: 0,
      end: 0,
      quality: "medium",
      fps: 60,
    })
  })

  it("keeps the frozen receipt shape", () => {
    const file = new File([new Uint8Array(1_024)], "clip.webm", { type: "video/webm" })
    const output = new File([new Uint8Array(2_048)], "clip-trim.webm", { type: "video/webm" })
    expect(
      trimReceipt(file, {
        file: output,
        width: 320,
        height: 180,
        duration: 1.4,
        start: 0.2,
        end: 1.6,
      }),
    ).toBe(
      [
        "Trimmed clip.webm",
        "Kept 0:00.2 → 0:01.6 (1.4 s).",
        "Output: clip-trim.webm · 320 × 180 · 1.4 s · 2 KB",
        "Encoded in this tab. Keep the original if you need a pristine copy.",
      ].join("\n"),
    )
  })

  it("rejects missing and non-video files before opening the recorder", async () => {
    const batch = definition.batch
    if (batch === undefined) throw new Error("video-trim must have a batch")
    await expect(
      batch.run({ files: [], values: values(), presetSlug: "video-trim" }, context()),
    ).rejects.toThrow("Choose a video to trim.")
    await expect(
      batch.run({ files: [textFile()], values: values(), presetSlug: "video-trim" }, context()),
    ).rejects.toThrow("is not a video this tool can read")
  })
})
