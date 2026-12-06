import { describe, expect, it } from "vitest"
import {
  baseName,
  channelLabel,
  clamp,
  extensionOf,
  isAudioFile,
  isGifFile,
  isVideoFile,
  MAX_GIF_FRAMES,
  MediaInputError,
  requireMedia,
  requireVideo,
  resolveRange,
  timecode,
  withSuffix,
} from "./media.ts"

describe("shared media helpers", () => {
  it("keeps the frozen file-name and extension rules", () => {
    expect(extensionOf("clip.MP4")).toBe("mp4")
    expect(extensionOf("no extension")).toBe("")
    expect(baseName("folder/track.m4a")).toBe("folder/track")
    expect(withSuffix("interview.mp4", "", "wav")).toBe("interview.wav")
    expect(withSuffix("clip.webm", "-muted", "webm")).toBe("clip-muted.webm")
    expect(withSuffix("archive.tar.gz", "-frames", "zip")).toBe("archive.tar-frames.zip")
    expect(MAX_GIF_FRAMES).toBe(300)
  })

  it("recognises the media types the legacy drawer accepted", () => {
    expect(isAudioFile(new File([], "voice.mp3"))).toBe(true)
    expect(isAudioFile(new File([], "clip.mp4", { type: "video/mp4" }))).toBe(false)
    expect(isVideoFile(new File([], "clip.mov"))).toBe(true)
    expect(isVideoFile(new File([], "clip.webm", { type: "video/webm" }))).toBe(true)
    expect(isVideoFile(new File([], "notes.txt"))).toBe(false)
    expect(isGifFile(new File([], "loop.gif"))).toBe(true)
    expect(isGifFile(new File([], "loop.gif", { type: "image/gif" }))).toBe(true)
    expect(isGifFile(new File([], "loop.png", { type: "image/png" }))).toBe(false)
  })

  it("rejects the wrong file type with the legacy wording", () => {
    expect(requireMedia([new File([], "clip.webm")], "Choose a file.")).toBeInstanceOf(File)
    expect(requireVideo([new File([], "clip.webm")], "Choose a file.")).toBeInstanceOf(File)
    expect(() => requireMedia([], "Choose an audio file.")).toThrow("Choose an audio file.")
    expect(() => requireMedia([new File([], "notes.txt")], "Choose a file.")).toThrow(
      /is not audio or video/iu,
    )
    expect(() => requireVideo([new File([], "tone.wav")], "Choose a video.")).toThrow(
      /is not a video/iu,
    )
    expect(() => requireVideo([], "Choose a video.")).toThrow(MediaInputError)
  })

  it("resolves the legacy range with end 0 meaning the rest", () => {
    expect(resolveRange(10, 1.25, 0)).toEqual({ start: 1.25, end: 10 })
    expect(resolveRange(10, 2, 4.5)).toEqual({ start: 2, end: 4.5 })
    expect(resolveRange(10, -2, 99)).toEqual({ start: 0, end: 10 })
    expect(() => resolveRange(10, 10, 0)).toThrow(/start is past the end/iu)
    expect(() => resolveRange(10, 4, 4.01)).toThrow(/range is empty/iu)
    expect(() => resolveRange(0, 0, 0)).toThrow(/usable duration/iu)
  })

  it("formats timecodes, channels and clamps", () => {
    expect(timecode(0)).toBe("0:00.0")
    expect(timecode(1.5)).toBe("0:01.5")
    expect(timecode(61.24)).toBe("1:01.2")
    expect(channelLabel(1)).toBe("mono")
    expect(channelLabel(2)).toBe("stereo")
    expect(channelLabel(6)).toBe("6 channels → stereo")
    expect(clamp(12, 0, 10)).toBe(10)
    expect(clamp(-2, 0, 10)).toBe(0)
  })
})
