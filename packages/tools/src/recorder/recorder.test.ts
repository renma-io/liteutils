import { describe, expect, it } from "vitest"
import { meta } from "./meta.ts"
import definition from "./index.ts"
import {
  photoExtension,
  photoMime,
  photoReceipt,
  startCamera,
  videoExtension,
  videoReceipt,
  type CapturedPhoto,
  type RecordedVideo,
} from "./capture.ts"

const video: RecordedVideo = {
  file: new File([new Uint8Array(2_048)], "recording.webm", { type: "video/webm" }),
  mime: "video/webm",
  extension: "webm",
  seconds: 12.34,
  hasAudio: true,
}

const photo: CapturedPhoto = {
  file: new File([new Uint8Array(1_024)], "photo.png", { type: "image/png" }),
  mime: "image/png",
  extension: "png",
  width: 1280,
  height: 720,
}

describe("recorder", () => {
  it("covers the three missing inventory rows as workspaces with locked modes", () => {
    expect(meta.id).toBe("recorder")
    expect(meta.kind).toBe("workspace")
    expect(meta.chain).toBe(false)
    expect(definition.meta).toBe(meta)
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "screen-recorder",
      "webcam-photo",
      "webcam-recorder",
    ])
    expect(meta.presets.map((preset) => preset.locked?.mode)).toEqual(["screen", "photo", "webcam"])
    expect(meta.presets.map((preset) => preset.category)).toEqual(["media", "images", "media"])
  })

  it("gives every preset original copy with a how-to and an FAQ", () => {
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.copy.howTo?.length ?? 0).toBeLessThanOrEqual(5)
    }
  })

  it("hides the screen controls on the photo preset", () => {
    const fields = meta.fields
    expect(fields["duration"]?.visibleWhen).toEqual({ field: "mode", is: ["screen", "webcam"] })
    expect(fields["audio"]?.visibleWhen).toEqual({ field: "mode", is: ["screen", "webcam"] })
    expect(fields["quality"]?.visibleWhen).toEqual({ field: "mode", is: ["screen", "webcam"] })
    expect(fields["photoFormat"]?.visibleWhen).toEqual({ field: "mode", is: ["photo"] })
    expect(fields["mirror"]?.visibleWhen).toEqual({ field: "mode", is: ["webcam", "photo"] })
  })

  it("maps the browser formats to honest file extensions", () => {
    expect(videoExtension("video/webm")).toBe("webm")
    expect(videoExtension("video/mp4")).toBe("mp4")
    expect(photoExtension("png")).toBe("png")
    expect(photoExtension("jpeg")).toBe("jpg")
    expect(photoMime("png")).toBe("image/png")
    expect(photoMime("jpeg")).toBe("image/jpeg")
  })

  it("writes a receipt that names the source, format and output without claiming an upload", () => {
    const text = videoReceipt(video, "screen")
    expect(text).toContain("Recorded 12.3 s from the screen.")
    expect(text).toContain("Format: WEBM with audio")
    expect(text).toContain("Output: recording.webm (2 KB)")
    expect(text).toContain("Nothing was uploaded.")
    expect(videoReceipt({ ...video, hasAudio: false }, "webcam")).toContain("without audio")
    expect(photoReceipt(photo)).toContain("Took a 1280 × 720 px photo from the webcam.")
    expect(photoReceipt(photo)).toContain("Output: photo.png (1 KB)")
  })

  it("turns a blocked camera into a plain permission message", async () => {
    const original = navigator.mediaDevices
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: () =>
          Promise.reject(new DOMException("The camera is blocked.", "NotAllowedError")),
      },
    })
    try {
      await expect(startCamera({ audio: false })).rejects.toThrow(
        "Camera access was blocked. Allow the camera in the site controls and press Start again.",
      )
    } finally {
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: original,
      })
    }
  })
})
