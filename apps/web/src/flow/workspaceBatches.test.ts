import { describe, expect, it } from "vitest"
import audioTrimmer from "@liteutils/tools/audio-trimmer"
import imageCrop from "@liteutils/tools/image-crop"
import pdfRedact from "@liteutils/tools/pdf-redact"
import pdfSign from "@liteutils/tools/pdf-sign"
import screenshotStudio from "@liteutils/tools/screenshot-studio"
import videoTrim from "@liteutils/tools/video-trim"
import voiceRecorder from "@liteutils/tools/voice-recorder"
import { asRunnableDefinition } from "../workers/jobValues.ts"

/**
 * The flow contract for workspace batches: a batch must be a runnable step,
 * and a workspace whose source is the microphone has no batch to run.
 */
describe("workspace batches", () => {
  it("exposes image crop as a main-thread file step", () => {
    const runnable = asRunnableDefinition(imageCrop)
    expect(runnable.runsIn).toBe("main")
    expect(runnable.meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
  })

  it("exposes video trim as a main-thread file step", () => {
    const runnable = asRunnableDefinition(videoTrim)
    expect(runnable.runsIn).toBe("main")
    expect(runnable.meta.produces).toEqual({ type: "files", tokens: ["video"], arity: "one" })
  })

  it("exposes audio trim as a main-thread file step", () => {
    const runnable = asRunnableDefinition(audioTrimmer)
    expect(runnable.runsIn).toBe("main")
    expect(runnable.meta.produces).toEqual({ type: "files", tokens: ["audio"], arity: "one" })
  })

  it("exposes screenshot framing as a main-thread file step", () => {
    const runnable = asRunnableDefinition(screenshotStudio)
    expect(runnable.runsIn).toBe("main")
    expect(runnable.meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
  })

  it("exposes PDF signing as a worker file step", () => {
    const runnable = asRunnableDefinition(pdfSign)
    expect(runnable.runsIn).toBe("worker")
    expect(runnable.meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
  })

  it("exposes PDF redaction as a main-thread file step", () => {
    const runnable = asRunnableDefinition(pdfRedact)
    expect(runnable.runsIn).toBe("main")
    expect(runnable.meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
  })

  it("keeps the voice recorder out of recipes and stacks", () => {
    expect(voiceRecorder.meta.kind).toBe("workspace")
    expect(voiceRecorder.batch).toBeUndefined()
    expect(() => asRunnableDefinition(voiceRecorder)).toThrow(
      /not a job or a workspace with a batch/,
    )
  })
})
