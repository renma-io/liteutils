import { Cause, Effect, Layer, Queue, Stream } from "effect"
import { CancelledError, WorkerCrashedError } from "@liteutils/domain"
import {
  JobWorkerHost,
  type JobWorkerChannel,
  type JobWorkerEvent,
  type WorkerJobRequest,
} from "@liteutils/services"
import type { JobHostRequest, JobHostResponse } from "./protocol.ts"

const workerStarts = (): number => {
  const value = Reflect.get(globalThis, "__liteutilsJobWorkerStarts")
  return typeof value === "number" ? value : 0
}

const recordWorkerStart = (): void => {
  Reflect.set(globalThis, "__liteutilsJobWorkerStarts", workerStarts() + 1)
}

type JobQueue = Queue.Queue<JobWorkerEvent, WorkerCrashedError | CancelledError | Cause.Done>

class SlotHost implements JobWorkerChannel {
  readonly #slotId: string
  #worker: Worker | null = null
  #activeJobId: string | null = null

  constructor(slotId: string) {
    this.#slotId = slotId
  }

  #ensureWorker(): Worker {
    if (this.#worker !== null) return this.#worker
    recordWorkerStart()
    this.#worker = new Worker(new URL("./jobHost.worker.ts", import.meta.url), {
      type: "module",
      name: `liteutils-job-${this.#slotId}`,
    })
    return this.#worker
  }

  run(
    request: WorkerJobRequest,
  ): Stream.Stream<JobWorkerEvent, WorkerCrashedError | CancelledError> {
    const slotId = this.#slotId
    const ensureWorker = (): Worker => this.#ensureWorker()
    const setActive = (jobId: string | null): void => {
      this.#activeJobId = jobId
    }
    const clearActive = (jobId: string): void => {
      if (this.#activeJobId === jobId) this.#activeJobId = null
    }
    const crash = (queue: JobQueue, reason: string): void => {
      const dying = this.#worker
      this.#worker = null
      this.#activeJobId = null
      dying?.terminate()
      Queue.failCauseUnsafe(
        queue,
        Cause.fail(
          new WorkerCrashedError({
            engineId: `job-slot-${slotId}`,
            reason,
          }),
        ),
      )
    }
    const handleMessage = (queue: JobQueue, message: JobHostResponse): void => {
      switch (message.type) {
        case "progress":
          Queue.offerUnsafe(queue, {
            type: "progress",
            pct: message.pct,
            stage: message.stage,
          })
          return
        case "result":
          setActive(null)
          Queue.offerUnsafe(queue, { type: "result", result: message.result })
          Queue.endUnsafe(queue)
          return
        case "failed":
          setActive(null)
          Queue.offerUnsafe(queue, { type: "failed", message: message.message })
          Queue.endUnsafe(queue)
          return
        case "cancelled":
          setActive(null)
          Queue.failCauseUnsafe(
            queue,
            Cause.fail(new CancelledError({ reason: "The job was cancelled." })),
          )
          return
        default: {
          const exhaustive: never = message
          return exhaustive
        }
      }
    }

    return Stream.callback((queue) =>
      Effect.gen(function* () {
        const worker = ensureWorker()
        setActive(request.jobId)

        const onMessage = (event: MessageEvent<JobHostResponse>): void => {
          if (event.data.jobId !== request.jobId) return
          handleMessage(queue, event.data)
        }

        const onError = (event: ErrorEvent): void => {
          crash(queue, event.message || "The worker crashed.")
        }

        const onMessageError = (): void => {
          crash(queue, "The worker message could not be decoded.")
        }

        worker.addEventListener("message", onMessage)
        worker.addEventListener("error", onError)
        worker.addEventListener("messageerror", onMessageError)
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            worker.removeEventListener("message", onMessage)
            worker.removeEventListener("error", onError)
            worker.removeEventListener("messageerror", onMessageError)
            clearActive(request.jobId)
          }),
        )

        const message: JobHostRequest = request
        worker.postMessage(message)
      }),
    )
  }

  get abort(): Effect.Effect<void> {
    return Effect.sync(() => {
      const worker = this.#worker
      const jobId = this.#activeJobId
      if (worker === null || jobId === null) return
      const message: JobHostRequest = { type: "cancel", jobId }
      worker.postMessage(message)
    })
  }

  get terminate(): Effect.Effect<void> {
    return Effect.sync(() => {
      this.#worker?.terminate()
      this.#worker = null
      this.#activeJobId = null
    })
  }
}

export const jobWorkerHostLayer: Layer.Layer<JobWorkerHost> = Layer.sync(JobWorkerHost, () => {
  const slots = new Map<string, SlotHost>()
  return JobWorkerHost.of({
    open: (slotId) => {
      const existing = slots.get(slotId)
      if (existing !== undefined) return existing
      const host = new SlotHost(slotId)
      slots.set(slotId, host)
      return host
    },
  })
})
