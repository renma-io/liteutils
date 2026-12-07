import { describe, expect, it } from "vitest"
import voiceRecorder from "@liteutils/tools/voice-recorder"
import { asRunnableDefinition } from "../workers/jobValues.ts"

/**
 * The flow contract for workspace batches: a batch must be a runnable step,
 * and a workspace whose source is the microphone has no batch to run.
 */
describe("workspace batches", () => {
  it("keeps the voice recorder out of recipes and stacks", () => {
    expect(voiceRecorder.meta.kind).toBe("workspace")
    expect(voiceRecorder.batch).toBeUndefined()
    expect(() => asRunnableDefinition(voiceRecorder)).toThrow(
      /not a job or a workspace with a batch/,
    )
  })
})
