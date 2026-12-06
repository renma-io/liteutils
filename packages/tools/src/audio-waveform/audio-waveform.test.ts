import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/mediaFixtures.ts"

type AudioWaveformValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<AudioWaveformValues> = {}): AudioWaveformValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<AudioWaveformValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "audio-waveform" }, context())

describe("audio-waveform", () => {
  it("keeps the frozen size, colour and transparency fields", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.fields.width).toMatchObject({ type: "number", default: 1200, min: 200, max: 4000 })
    expect(meta.fields.height).toMatchObject({ type: "number", default: 320, min: 80, max: 2000 })
    expect(meta.fields.color).toMatchObject({ type: "color", default: "#211D17" })
    expect(meta.fields.background).toMatchObject({ type: "color", default: "#F4F0E8" })
    expect(meta.fields.transparent).toMatchObject({ type: "toggle", default: true })
    expect(meta.accepts).toEqual({
      tokens: ["video", "audio"],
      mimes: ["audio/*", "video/*"],
      extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
      multiple: false,
      min: 1,
    })
    expect(meta.sample).toBe("audio")
    expect(meta.primaryAction).toBe("Render")
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.presets[0]?.slug).toBe("audio-waveform")
  })

  it("maps and clamps the saved waveform options", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("audio-waveform must map legacy options")
    expect(legacy({}, "audio-waveform")).toEqual({
      width: 1200,
      height: 320,
      color: "#211D17",
      background: "#F4F0E8",
      transparent: true,
    })
    expect(
      legacy(
        {
          width: "800",
          height: "200",
          color: " #000000 ",
          background: "#FFFFFF",
          transparent: "false",
        },
        "audio-waveform",
      ),
    ).toEqual({
      width: 800,
      height: 200,
      color: "#000000",
      background: "#FFFFFF",
      transparent: false,
    })
    expect(legacy({ width: "10", height: "9999", transparent: "on" }, "audio-waveform")).toEqual({
      width: 200,
      height: 2000,
      color: "#211D17",
      background: "#F4F0E8",
      transparent: true,
    })
  })

  it("returns a notice for a missing file", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not draw this waveform",
      body: "Choose an audio file to draw.",
    })
  })

  it("returns a notice for a non-media file", async () => {
    const result = await run([textFile()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not draw this waveform",
    })
  })

  it("decodes the switch and size values", () => {
    expect(values({ transparent: false, width: 640, height: 120 })).toMatchObject({
      transparent: false,
      width: 640,
      height: 120,
    })
  })
})
