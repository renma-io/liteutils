import { describe, expect, it } from "vitest"
import definition from "./index.ts"
import { aspectLabel, describeVideo, timingPoints } from "./inspect.ts"
import { meta } from "./meta.ts"

describe("video-inspector", () => {
  it("covers the metadata inventory row with a text output", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.presets.map((preset) => preset.slug)).toEqual(["video-inspector"])
    expect(meta.presets[0]?.name).toBe("Video Metadata")
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.sample).toBe("video")
    expect(meta.primaryAction).toBe("Inspect")
    expect(meta.presets[0]?.description.length).toBeGreaterThanOrEqual(20)
    expect(meta.presets[0]?.description.length).toBeLessThanOrEqual(120)
    expect(meta.presets[0]?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(meta.presets[0]?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("reduces frame sizes to a readable aspect ratio", () => {
    expect(aspectLabel(1920, 1080)).toBe("16:9")
    expect(aspectLabel(1080, 1920)).toBe("9:16")
    expect(aspectLabel(640, 640)).toBe("1:1")
    expect(aspectLabel(0, 0)).toBe("1:1")
    expect(aspectLabel(1918, 1080)).toBe("959:540")
  })

  it("spaces five timing points across the clip", () => {
    expect(timingPoints(0)).toEqual([])
    expect(timingPoints(-1)).toEqual([])
    expect(timingPoints(10)).toEqual(["0:00.0", "0:02.5", "0:05.0", "0:07.5", "0:10.0"])
  })

  it("writes a local report with and without timings", () => {
    const facts = {
      name: "clip.mp4",
      size: 2_048,
      mime: "video/mp4",
      duration: 12.34,
      width: 1920,
      height: 1080,
    }
    const report = describeVideo(facts, true)
    expect(report.text).toContain("File: clip.mp4")
    expect(report.text).toContain("Size: 2 KB")
    expect(report.text).toContain("Duration: 12.3 s (0:12.3)")
    expect(report.text).toContain("Frame: 1920 × 1080 px")
    expect(report.text).toContain("Aspect: 16:9")
    expect(report.text).toContain("Timings:")
    expect(report.text).toContain("nothing was uploaded")
    expect(describeVideo(facts, false).timings).toEqual([])
  })

  it("maps the legacy timing toggle", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("video-inspector has no legacyOptions")
    expect(legacy({}, "video-inspector")).toEqual({ includeTimes: true })
    expect(legacy({ includeTimes: "false" }, "video-inspector")).toEqual({ includeTimes: false })
  })
})
