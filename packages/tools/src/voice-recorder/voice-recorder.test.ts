import { describe, expect, it } from "vitest"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { recordingExtension, voiceReceipt } from "./record.ts"

describe("voice-recorder", () => {
  it("declares a no-input workspace with no chain or batch", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.chain).toBe(false)
    expect(meta.icon).toBe("mic")
    expect(meta).not.toHaveProperty("accepts")
    expect(meta).not.toHaveProperty("sample")
    expect(meta).not.toHaveProperty("produces")
    expect(definition.batch).toBeUndefined()
    expect(meta.presets[0]).toMatchObject({
      slug: "voice-recorder",
      name: "Voice Recorder",
      description: "Record from your microphone and save the audio.",
    })
    expect(meta.fields.duration).toMatchObject({ default: 5, min: 1, max: 100 })
    expect(meta.fields.quality).toMatchObject({ type: "choice", default: "medium" })
  })

  it("maps the legacy duration and quality", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("voice-recorder must map legacy options")
    expect(legacy({ duration: "12.6", quality: "high" }, "voice-recorder")).toEqual({
      duration: 13,
      quality: "high",
    })
    expect(legacy({ duration: "0", quality: "loud" }, "voice-recorder")).toEqual({
      duration: 1,
      quality: "medium",
    })
    expect(legacy({ duration: "500" }, "voice-recorder")).toEqual({
      duration: 100,
      quality: "medium",
    })
  })

  it("picks the frozen extension from the recorded MIME type", () => {
    expect(recordingExtension("audio/webm;codecs=opus")).toBe("webm")
    expect(recordingExtension("audio/mp4")).toBe("m4a")
    expect(recordingExtension("audio/ogg;codecs=opus")).toBe("ogg")
  })

  it("keeps the frozen receipt wording", () => {
    const file = new File([new Uint8Array(2_048)], "memo.webm", { type: "audio/webm" })
    expect(
      voiceReceipt({ file, seconds: 5, extension: "webm", mime: "audio/webm" }, "medium"),
    ).toBe(
      [
        "Recorded 5.0 s from the microphone.",
        "Format: WEBM · medium quality",
        "Output: memo.webm (2 KB)",
        "The recording stayed in memory until this download. Nothing was uploaded.",
      ].join("\n"),
    )
  })
})
