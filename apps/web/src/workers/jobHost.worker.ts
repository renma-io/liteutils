/// <reference lib="webworker" />
import type { JobWorkerEvent, JobWorkerRequest, WorkerJobRequest } from "@liteutils/services"
import type { Result } from "@liteutils/toolkit"
import { loadRegistered } from "@liteutils/tools-catalog/registry"
import type { JobHostRequest, JobHostResponse } from "./protocol.ts"
import { asRunnableDefinition, decodeJobValues, isResult, messageOf } from "./jobValues.ts"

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
  const definition = asRunnableDefinition(module.default)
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
