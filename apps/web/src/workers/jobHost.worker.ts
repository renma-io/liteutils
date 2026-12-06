/// <reference lib="webworker" />
import { Effect, Stream } from "effect"
import type {
  JobWorkerEvent,
  JobWorkerRequest,
  LegacyWorkerRequest,
  WorkerJobRequest,
} from "@liteutils/services"
import type { Result } from "@liteutils/toolkit"
import { loadToolModule } from "@liteutils/tools-catalog/loaders"
import { artifactFile } from "@liteutils/tools-catalog/artifacts"
import { loadRegistered } from "@liteutils/tools-catalog/registry"
import type { JobHostRequest, JobHostResponse } from "./protocol.ts"
import { asJobDefinition, decodeJobValues, isResult, messageOf } from "./jobValues.ts"

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- a dedicated worker’s global is the worker scope
const scope = self as unknown as DedicatedWorkerGlobalScope

interface ActiveRun {
  readonly jobId: string
  readonly controller: AbortController
}

let active: ActiveRun | null = null

const post = (message: JobHostResponse): void => {
  scope.postMessage(message)
}

const progressOf = (jobId: string, pct: number, stage: string): void => {
  post({
    type: "progress",
    jobId,
    pct: Math.max(0, Math.min(100, pct)),
    stage,
  })
}

const runCatalogJob = async (
  request: JobWorkerRequest,
  controller: AbortController,
): Promise<Result> => {
  const module = await loadRegistered(request.implId)
  const definition = asJobDefinition(module.default)
  const values = decodeJobValues(definition, request.values, request.presetSlug)
  const result = await definition.run(
    {
      files: request.files,
      values,
      presetSlug: request.presetSlug,
    },
    {
      signal: controller.signal,
      progress: (pct, stage) => progressOf(request.jobId, pct, stage),
    },
  )
  if (!isResult(result)) {
    throw new Error("The job returned an invalid result.")
  }
  return result
}

interface LegacyOutput {
  readonly files: ReadonlyArray<File>
  readonly text: string
}

const runLegacyJob = async (request: LegacyWorkerRequest): Promise<LegacyOutput> => {
  const module = await loadToolModule(request.toolSlug)
  if (module === undefined) {
    throw new Error(`No legacy implementation is registered for “${request.toolSlug}”.`)
  }
  const events = await Effect.runPromise(
    module
      .run({
        toolSlug: request.toolSlug,
        engineId: request.engineId,
        files: request.files,
        text: request.text,
        options: request.options,
      })
      .pipe(
        Stream.tap((event) =>
          Effect.sync(() => {
            if (event.type === "PROGRESS") {
              progressOf(request.jobId, event.pct, event.stage)
            }
          }),
        ),
        Stream.runCollect,
      ),
  )

  const files: Array<File> = []
  let text = ""
  for (const event of events) {
    if (event.type !== "OUTPUTS") continue
    text = event.text
    for (const artifact of event.outputs) {
      const file = artifactFile(artifact.id)
      if (file !== undefined) files.push(file)
    }
  }
  return { files, text }
}

const run = async (request: WorkerJobRequest): Promise<void> => {
  if (active !== null) {
    post({
      type: "failed",
      jobId: request.jobId,
      message: "The worker already has a job in flight.",
    })
    return
  }
  const controller = new AbortController()
  const current: ActiveRun = {
    jobId: request.jobId,
    controller,
  }
  active = current
  try {
    if (request.type === "legacy") {
      const output = await runLegacyJob(request)
      post({ type: "result", jobId: request.jobId, result: output })
      return
    }

    const result = await runCatalogJob(request, controller)
    post({ type: "result", jobId: request.jobId, result })
  } catch (cause) {
    if (controller.signal.aborted) {
      post({ type: "cancelled", jobId: request.jobId })
    } else {
      post({ type: "failed", jobId: request.jobId, message: messageOf(cause) })
    }
  } finally {
    if (active === current) active = null
  }
}

scope.addEventListener("message", (event: MessageEvent<JobHostRequest>) => {
  const request = event.data
  if (request.type === "cancel") {
    if (active?.jobId === request.jobId) {
      active.controller.abort()
    }
    return
  }
  void run(request)
})

export type { JobWorkerEvent }
